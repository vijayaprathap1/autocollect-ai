import { useEffect, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/components/ui";
import { CONTACT_EMAIL, Logo, btnPrimary } from "@/components/marketing";
import { DATA_LOCATION } from "@/pages/Legal";

/**
 * Public homepage at "/": the done-for-you follow-up service for US bookkeeping
 * firms. The software's own marketing page lives at /software and is
 * deliberately not linked from here.
 */

/** Business details shown on the page. A null value shows a marked placeholder: fill them all in before this goes live. */
const BUSINESS: { owner: string; email: string; phone: string | null; address: string | null; photo: string | null } = {
  owner: "Vijayaprathap",
  email: CONTACT_EMAIL,
  /** US number, e.g. "+1 555 010 0000". */
  phone: null,
  address: null,
  /** Path of an image in apps/web/public, e.g. "/owner.jpg". */
  photo: null,
};

const REVIEW_HREF = `mailto:${BUSINESS.email}?subject=${encodeURIComponent("Free review of one client")}&body=${encodeURIComponent(
  "Hi,\n\nI would like a free review of one client.\n\nFirm name:\nAbout how many overdue invoices:\nBest time to talk (and time zone):\n",
)}`;

const STEPS = [
  { title: "Send a list", body: "Send us one client’s overdue invoices. A spreadsheet or an export from QuickBooks is fine." },
  { title: "Approve the messages", body: "You see the wording before anything goes out. Nothing is sent until you say yes." },
  { title: "Get a report every Friday", body: "See what was sent, who replied, what was paid and what needs a decision from you." },
];

// Made-up rows, labelled as example data on the page.
const SAMPLE = [
  { invoice: "INV-1001", amount: "$2,400", late: "12 days", last: "No follow-up yet", next: "Send a friendly reminder" },
  { invoice: "INV-1002", amount: "$860", late: "34 days", last: "Promised to pay Friday", next: "Wait until Friday, then check" },
  { invoice: "INV-1003", amount: "$5,150", late: "47 days", last: "Says the amount is wrong", next: "Pause and ask your firm" },
];

const NEVER = [
  { title: "No threats", body: "Every message is polite and uses wording you approved." },
  { title: "No credit reporting", body: "We never report anyone to a credit bureau." },
  { title: "No holding money", body: "Customers pay your client directly. The money never passes through us." },
];

const INCLUDED = ["Up to 30 overdue invoices per client", "Messages sent under your firm’s name", "Replies read and sorted", "A report every Friday", "Cancel before the next month starts"];

const FAQS: { q: string; a: ReactNode }[] = [
  {
    q: "QuickBooks already sends reminders. Why use this?",
    a: "QuickBooks can send the reminder. Someone still has to read the replies, notice a dispute, remember a promised date and decide what to do next. That is the part we do.",
  },
  {
    q: "Who handles the replies?",
    a: "We read and sort them. If a customer questions an invoice, we pause the reminders and send it to you. Decisions about discounts, payment plans or the amount owed always stay with you and your client.",
  },
  {
    q: "Is our client data safe?",
    a: (
      <>
        We only need the invoice details and a contact for each customer. Please do not send bank logins or card numbers. The work is done from India and the data is stored in{" "}
        {DATA_LOCATION}. Our{" "}
        <Link to="/security" className="font-medium text-indigo-700 underline underline-offset-2">
          Security page
        </Link>{" "}
        and{" "}
        <Link to="/privacy" className="font-medium text-indigo-700 underline underline-offset-2">
          Privacy Policy
        </Link>{" "}
        list how it is protected and which providers are involved.
      </>
    ),
  },
  { q: "Which invoices do you take?", a: "Business invoices only, where one business has billed another. We do not follow up with consumers." },
];

function Placeholder({ children }: { children: ReactNode }) {
  return <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-900">[{children}]</span>;
}

function Phone() {
  if (!BUSINESS.phone) return <Placeholder>US phone number</Placeholder>;
  return (
    <a href={`tel:${BUSINESS.phone.replace(/[^+\d]/g, "")}`} className="font-medium text-indigo-700 hover:underline">
      {BUSINESS.phone}
    </a>
  );
}

function Email() {
  return (
    <a href={`mailto:${BUSINESS.email}`} className="font-medium text-indigo-700 hover:underline">
      {BUSINESS.email}
    </a>
  );
}

function ReviewButton({ className }: { className?: string }) {
  return (
    <a href={REVIEW_HREF} className={cn(btnPrimary, "px-6 py-3.5 text-base", className)}>
      Get a free review of one client
    </a>
  );
}

function Section({ id, title, lead, tinted = false, children }: { id: string; title: string; lead?: string; tinted?: boolean; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={cn("border-t border-slate-200 py-14 sm:py-20", tinted && "bg-slate-50")}>
      <div className="mx-auto max-w-4xl px-5">
        <h2 id={id} className="text-2xl font-semibold text-navy sm:text-3xl">
          {title}
        </h2>
        {lead && <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">{lead}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

export function Service() {
  useEffect(() => {
    document.title = "Invoice follow-up for US bookkeeping firms — AutoCollect AI";
    window.scrollTo(0, 0);
  }, []);

  return (
    // Always light, whatever theme the app is set to.
    <div style={{ "--color-primary": "79 70 229", "--color-primary-hover": "67 56 202", colorScheme: "light" } as CSSProperties} className="min-h-screen bg-white text-base text-slate-700">
      <header className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-5">
        <Link to="/" aria-label="AutoCollect AI home">
          <Logo />
        </Link>
        <a href="#price" className="text-sm font-semibold text-navy hover:text-indigo-700">
          Price
        </a>
      </header>

      <main>
        <section className="mx-auto max-w-4xl px-5 pb-16 pt-12 sm:pb-24 sm:pt-20">
          <p className="text-sm font-semibold text-indigo-700">For US bookkeeping firms</p>
          <h1 className="mt-3 max-w-3xl text-balance text-4xl font-semibold leading-[1.1] text-navy sm:text-5xl">We follow up on your clients&rsquo; late invoices, under your firm&rsquo;s name</h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600">
            You approve the messages. We send them, read the replies and report back every Friday. $149 per client per month.
          </p>
          <ReviewButton className="mt-8 w-full sm:w-auto" />
          <p className="mt-4 text-sm leading-7 text-slate-600">
            Or email <Email /> or call <Phone />
          </p>
        </section>

        <Section id="how" title="How it works" tinted>
          <ol className="grid gap-8 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-sm font-semibold text-white" aria-hidden="true">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-navy">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed">{s.body}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="sample" title="What a free review looks like" lead="You send one client’s list. We send back a next step for each invoice. There is nothing to pay and no need to sign up.">
          <div className="rounded-2xl border border-slate-200">
            <p className="border-b border-slate-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Example data. These are not real invoices.</p>
            {/* Phones: each invoice is a stacked block, so the next step is never off screen. */}
            <table className="block text-left text-sm sm:table">
              <thead className="sr-only sm:not-sr-only sm:table-header-group">
                <tr className="border-slate-200">
                  {["Invoice", "Amount", "Days late", "Last contact", "Next step"].map((h) => (
                    <th key={h} scope="col" className="bg-white px-4 py-3 text-slate-600">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="block sm:table-row-group">
                {SAMPLE.map((r) => (
                  <tr key={r.invoice} className="block space-y-1 border-slate-200 p-4 sm:table-row sm:p-0">
                    <th scope="row" className="block font-semibold text-navy sm:table-cell sm:px-4 sm:py-3 sm:font-medium">
                      {r.invoice}
                    </th>
                    <td className="block sm:table-cell sm:px-4 sm:py-3">{r.amount}</td>
                    <td className="block sm:table-cell sm:px-4 sm:py-3">
                      {r.late}
                      <span className="sm:hidden"> late</span>
                    </td>
                    <td className="block sm:table-cell sm:px-4 sm:py-3">{r.last}</td>
                    <td className="block font-medium text-navy sm:table-cell sm:px-4 sm:py-3">
                      <span className="sm:hidden">Next: </span>
                      {r.next}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section id="never" title="What we never do" tinted>
          <ul className="grid gap-8 sm:grid-cols-3">
            {NEVER.map((n) => (
              <li key={n.title}>
                <h3 className="text-lg font-semibold text-navy">{n.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed">{n.body}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="price" title="One simple price">
          <div className="rounded-2xl border border-slate-200 p-6 sm:p-8">
            <p className="text-navy">
              <span className="text-5xl font-semibold tracking-tight">$149</span> <span className="text-slate-600">per client per month</span>
            </p>
            <ul className="mt-6 list-disc space-y-2 pl-5 text-[15px]">
              {INCLUDED.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <ReviewButton className="mt-8 w-full sm:w-auto" />
          </div>
        </Section>

        <Section id="about" title="Who does the work" tinted>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            {BUSINESS.photo ? (
              <img src={BUSINESS.photo} alt={BUSINESS.owner} width={128} height={128} className="h-32 w-32 shrink-0 rounded-full object-cover" />
            ) : (
              <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-amber-400 bg-amber-100 text-sm font-medium text-amber-900">[Photo]</div>
            )}
            <div>
              <h3 className="text-lg font-semibold text-navy">{BUSINESS.owner}</h3>
              <p className="mt-2 max-w-xl leading-relaxed">
                I run this service and do the work myself, so you always deal with the same person. I am based in India and reminders go out during US working hours.
              </p>
              <p className="mt-3 text-[15px] leading-7">
                <Phone /> · <Email />
              </p>
            </div>
          </div>
        </Section>

        <Section id="faq" title="Common questions">
          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {FAQS.map((f) => (
              <details key={f.q}>
                <summary className="cursor-pointer py-4 font-semibold text-navy hover:text-indigo-700">{f.q}</summary>
                <p className="max-w-2xl pb-5 text-[15px] leading-relaxed">{f.a}</p>
              </details>
            ))}
          </div>
        </Section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 py-10 text-sm text-slate-600">
        <div className="mx-auto flex max-w-4xl flex-col gap-6 px-5 sm:flex-row sm:justify-between">
          <address className="not-italic leading-7">
            AutoCollect AI
            <br />
            {BUSINESS.address ?? <Placeholder>Postal address</Placeholder>}
            <br />
            <Email />
          </address>
          <nav aria-label="Footer" className="flex flex-wrap content-start gap-x-5 gap-y-2">
            {[
              { to: "/terms", label: "Terms" },
              { to: "/privacy", label: "Privacy" },
              { to: "/security", label: "Security" },
              { to: "/dpa", label: "DPA" },
            ].map((l) => (
              <Link key={l.to} to={l.to} className="hover:text-navy hover:underline">
                {l.label}
              </Link>
            ))}
            <Link to="/login" className="text-xs leading-5 text-slate-500 hover:text-navy hover:underline">
              Sign in
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
