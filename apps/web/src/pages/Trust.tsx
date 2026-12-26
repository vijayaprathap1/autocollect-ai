import { Link } from "react-router-dom";
import { CONTACT_EMAIL } from "@/components/marketing";
import {
  DATA_LOCATION,
  LegalPage,
  Mail,
  OPERATOR,
  SUBPROCESSORS,
  type Section,
} from "./Legal";

/**
 * Security overview and Data Processing Agreement.
 *
 * Like the Terms and Privacy Policy, these describe how the product actually
 * behaves. Every claim here is backed by code (see the comments); change the
 * page when the behaviour changes.
 */

const A = ({ to, children }: { to: string; children: React.ReactNode }) => (
  <Link to={to} className="font-medium text-primary hover:underline">
    {children}
  </Link>
);

// ─── Security ────────────────────────────────────────────────────────────────

export function Security() {
  const sections: Section[] = [
    {
      id: "isolation",
      title: "Each workspace is walled off",
      body: (
        <>
          <p>
            Every workspace&rsquo;s customers, invoices, messages and settings
            live behind <strong>Postgres row-level security</strong>. The
            database itself refuses to return another workspace&rsquo;s rows, so
            isolation does not depend on every query being written correctly.
            Queries also filter by workspace explicitly, as a second layer.
          </p>
          <p>
            The application connects with a least-privilege database role that
            cannot bypass those rules. Background jobs and webhooks use a
            separate role, and schema changes use a third.
          </p>
        </>
      ),
    },
    {
      id: "encryption",
      title: "Encryption",
      body: (
        <ul>
          <li>
            <strong>In transit:</strong> all traffic uses HTTPS, with HSTS so
            browsers never fall back to plain HTTP.
          </li>
          <li>
            <strong>Connection tokens</strong> for Stripe, QuickBooks and Xero,
            and two-factor secrets, are encrypted with AES-256-GCM before they
            are stored. Encryption keys are kept outside the database and can be
            rotated.
          </li>
          <li>
            <strong>Passwords</strong> are hashed with argon2id and never stored
            or logged in readable form.
          </li>
          <li>
            <strong>At rest:</strong> the database and backups are encrypted by
            our database provider.
          </li>
        </ul>
      ),
    },
    {
      id: "access",
      title: "Sign-in and access",
      body: (
        <ul>
          <li>
            Two-factor sign-in with an authenticator app, with one-time recovery
            codes.
          </li>
          <li>
            Sign-in with Google, if you prefer not to have another password.
          </li>
          <li>
            Sessions are stored on our servers, so you can see each signed-in
            device and sign it out from Settings.
          </li>
          <li>
            Sign-in, password reset and other sensitive actions are rate limited
            to slow down guessing.
          </li>
          <li>
            Roles (owner, admin, member) control who can change billing,
            integrations and team access.
          </li>
          <li>
            Requests that change data are protected against cross-site request
            forgery.
          </li>
        </ul>
      ),
    },
    {
      id: "integrations",
      title: "Connections to your tools",
      body: (
        <ul>
          <li>
            Stripe, QuickBooks and Xero are connected with their official OAuth
            flows. We never see your passwords for those services, and we ask
            only for the permissions the features need. For example, Xero access
            covers invoices, payments, and read-only contacts and settings.
          </li>
          <li>
            Disconnecting a tool revokes our access straight away: stored tokens
            are deleted, and Stripe access is deauthorised.
          </li>
          <li>
            Incoming webhooks from Stripe, Postmark and Xero are checked against
            their signatures and processed exactly once.
          </li>
          <li>
            Card payments are handled entirely by Stripe. Card numbers never
            reach our servers.
          </li>
        </ul>
      ),
    },
    {
      id: "ai",
      title: "AI and your data",
      body: (
        <>
          <p>
            When AI reply handling is on, the text of a customer&rsquo;s reply
            is sent to our AI provider (OpenAI or Anthropic) through their
            business API to classify it and draft a suggested response. Under
            those providers&rsquo; API terms, this data is{" "}
            <strong>not used to train their models</strong>. We do not use your
            data to train models either.
          </p>
          <p>
            AI output is a suggestion. Disputes pause reminders for a person to
            review, and replies are not sent to your customers without the
            safeguards you configure.
          </p>
        </>
      ),
    },
    {
      id: "infrastructure",
      title: "Infrastructure and data location",
      body: (
        <ul>
          <li>
            The application runs on Vercel and the database on Neon Postgres,
            both in {DATA_LOCATION}. Email, payments, AI and monitoring
            providers are mostly in the United States (see the list in the{" "}
            <A to="/privacy#sharing">Privacy Policy</A>).
          </li>
          <li>
            The database keeps point-in-time history, so it can be restored
            after an incident. Schema changes are versioned and checked before
            they run.
          </li>
          <li>
            Application errors are reported to our error monitoring so problems
            are found and fixed quickly. Email addresses, phone numbers,
            card-like numbers and secrets are removed from error reports before
            they leave our servers.
          </li>
        </ul>
      ),
    },
    {
      id: "audit",
      title: "Audit trail",
      body: (
        <ul>
          <li>
            Team changes, integration connections, settings and template
            changes, imports and data exports are recorded in your
            workspace&rsquo;s audit log with who did it and when.
          </li>
          <li>
            Admins see a <strong>security log</strong> in Settings &rarr; Team:
            every sign-in (with method, device and IP address), failed sign-in,
            password change and reset, two-factor change and device sign-out by
            members of the workspace, kept for a year.
          </li>
          <li>
            The activity feed shows every reminder sent and every reply
            received.
          </li>
        </ul>
      ),
    },
    {
      id: "your-data",
      title: "Your data stays yours",
      body: (
        <ul>
          <li>
            Workspace owners can export all workspace data from Settings at any
            time.
          </li>
          <li>
            Owners can delete the workspace, and any user can delete their
            account, from Settings. Data is removed within 30 days.
          </li>
          <li>
            We never sell data or show advertising, and there are no tracking
            cookies. Customer data is processed under our{" "}
            <A to="/dpa">Data Processing Agreement</A>.
          </li>
        </ul>
      ),
    },
    {
      id: "report",
      title: "Reporting a vulnerability",
      body: (
        <>
          <p>
            If you think you have found a security issue, email <Mail /> with
            &ldquo;Security&rdquo; in the subject. Please give us a reasonable
            time to fix it before telling anyone else, and don&rsquo;t access or
            change other people&rsquo;s data while testing. We will reply within
            three working days and keep you updated until it is fixed.
          </p>
          <p>
            Our contact details are also published at{" "}
            <a
              href="/.well-known/security.txt"
              className="font-medium text-primary hover:underline"
            >
              /.well-known/security.txt
            </a>
            .
          </p>
        </>
      ),
    },
  ];

  return (
    <LegalPage
      title="Security"
      path="/security"
      eyebrow="Trust"
      intro={
        <p>
          AutoCollect AI holds your customers, your invoices and your
          connections to Stripe, QuickBooks and Xero. This page explains, in
          plain language, how we protect them. If your security team needs more
          detail or a completed questionnaire, email{" "}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="font-medium text-primary hover:underline"
          >
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      }
      sections={sections}
    />
  );
}

// ─── Data Processing Agreement ───────────────────────────────────────────────

export function Dpa() {
  const sections: Section[] = [
    {
      id: "parties",
      title: "Parties and scope",
      body: (
        <>
          <p>
            This Data Processing Agreement (&ldquo;DPA&rdquo;) is between you,
            the customer that holds an AutoCollect AI workspace
            (&ldquo;you&rdquo;, the controller), and {OPERATOR}{" "}
            (&ldquo;we&rdquo;, the processor). It forms part of our{" "}
            <A to="/terms">Terms of Service</A> and applies whenever we process
            personal data on your behalf. It applies automatically; you do not
            need to sign anything.
          </p>
          <p>
            It is written to meet Article 28 of the EU GDPR and the UK GDPR, and
            applies equally under other data-protection laws that give you the
            same rights, such as India&rsquo;s Digital Personal Data Protection
            Act and the California Consumer Privacy Act (where we act as your
            service provider).
          </p>
        </>
      ),
    },
    {
      id: "processing",
      title: "What we process",
      body: (
        <ul>
          <li>
            <strong>Subject matter and purpose:</strong> providing the service:
            importing invoices, sending payment reminders, providing payment
            links, routing and classifying customer replies, and reporting.
          </li>
          <li>
            <strong>Data subjects:</strong> your customers and their contacts,
            and your own users.
          </li>
          <li>
            <strong>Personal data:</strong> names, email addresses, phone
            numbers, company names, invoice and payment details, and the content
            of messages exchanged with your customers. We do not need
            special-category data and you agree not to put it in the service.
          </li>
          <li>
            <strong>Duration:</strong> for as long as you use the service, and
            then until deletion under section 9.
          </li>
        </ul>
      ),
    },
    {
      id: "instructions",
      title: "Your instructions",
      body: (
        <p>
          We process personal data only on your documented instructions. Those
          instructions are the Terms, this DPA and how you configure the service
          (for example, which tools you connect and which reminders you turn
          on). We will tell you if we believe an instruction breaks
          data-protection law. If a law requires us to process data in another
          way, we will tell you first unless that law forbids it.
        </p>
      ),
    },
    {
      id: "confidentiality",
      title: "Confidentiality",
      body: (
        <p>
          Anyone we authorise to access personal data is bound by
          confidentiality and accesses it only as needed to run, support or
          secure the service.
        </p>
      ),
    },
    {
      id: "security",
      title: "Security measures",
      body: (
        <p>
          We maintain the technical and organisational measures described on our{" "}
          <A to="/security">Security page</A>. These include database-level
          workspace isolation, encryption in transit and of stored credentials,
          hashed passwords, two-factor sign-in, access controls and audit
          logging. We may improve these measures over time but will not reduce
          the overall level of protection.
        </p>
      ),
    },
    {
      id: "subprocessors",
      title: "Sub-processors",
      body: (
        <>
          <p>
            You authorise us to use the sub-processors listed below. Each one is
            bound by data-protection terms that protect the data at least as
            well as this DPA. We remain responsible for their work.
          </p>
          <ul>
            {SUBPROCESSORS.map(([name, purpose]) => (
              <li key={name}>
                <strong>{name}</strong>: {purpose}
              </li>
            ))}
          </ul>
          <p>
            We will email workspace owners at least 14 days before adding or
            replacing a sub-processor. If you object on reasonable
            data-protection grounds and we cannot address the concern, you may
            close your workspace and we will refund any prepaid fees for the
            unused period.
          </p>
        </>
      ),
    },
    {
      id: "assistance",
      title: "Helping you meet your obligations",
      body: (
        <ul>
          <li>
            <strong>Data subject requests:</strong> you can find, export,
            correct and delete customer data in the service. If a person
            contacts us directly about data you control, we will pass the
            request to you without responding ourselves, unless the law requires
            it.
          </li>
          <li>
            <strong>Impact assessments and regulators:</strong> we will give you
            reasonable information you need for a data-protection impact
            assessment or a regulator&rsquo;s enquiry.
          </li>
        </ul>
      ),
    },
    {
      id: "breach",
      title: "Personal data breaches",
      body: (
        <p>
          If we become aware of a breach affecting your personal data, we will
          notify the workspace owner without undue delay, and within 72 hours
          where feasible. We will tell you what happened, what data was
          involved, what we are doing about it and who to contact, and keep you
          updated as we learn more.
        </p>
      ),
    },
    {
      id: "deletion",
      title: "Return and deletion",
      body: (
        <p>
          You can export workspace data from Settings at any time. When you
          delete your workspace, or your account ends, we delete the personal
          data within 30 days, except where the law requires us to keep it. Any
          copy we must keep stays protected by this DPA.
        </p>
      ),
    },
    {
      id: "audits",
      title: "Audits",
      body: (
        <p>
          We will answer reasonable written security questionnaires and give you
          the information needed to show we comply with this DPA. If that is not
          enough, or a regulator requires it, you may audit our compliance once
          a year on 30 days&rsquo; notice, at your cost, during business hours,
          and in a way that protects other customers&rsquo; data and our
          security.
        </p>
      ),
    },
    {
      id: "transfers",
      title: "International transfers",
      body: (
        <p>
          We operate from India and store data in {DATA_LOCATION}; some
          sub-processors are in the United States. Where data-protection law
          requires a transfer mechanism for personal data leaving the EEA, UK or
          Switzerland, the EU Standard Contractual Clauses (Module 2, controller
          to processor; or Module 3 where you are yourself a processor), with
          the UK International Data Transfer Addendum where applicable, are
          incorporated into this DPA by reference. You are the data exporter and
          we are the data importer. Our sub-processors use equivalent
          safeguards.
        </p>
      ),
    },
    {
      id: "general",
      title: "Liability and general terms",
      body: (
        <p>
          Liability under this DPA is subject to the limits in the Terms of
          Service. If this DPA conflicts with the Terms, this DPA wins for
          personal-data matters, and the Standard Contractual Clauses win over
          both. To get a countersigned copy for your records, email <Mail />.
        </p>
      ),
    },
  ];

  return (
    <LegalPage
      title="Data Processing Agreement"
      path="/dpa"
      intro={
        <p>
          This agreement covers the personal data you bring into AutoCollect AI
          about your customers: how we process it on your behalf, how we protect
          it and how we help you meet your own obligations. It is part of our
          Terms of Service and applies automatically to every workspace.
        </p>
      }
      sections={sections}
    />
  );
}
