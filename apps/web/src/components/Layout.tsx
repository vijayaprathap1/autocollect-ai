import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMe } from "@/lib/me";
import { cn, Icon, type IconName } from "@/components/ui";
import { hexToRgbTriple } from "@/lib/format";
import { getNotifications, getOrganizations, logout, markNotificationRead, searchWorkspace, switchOrganization } from "@/lib/api";
import { useToast } from "@/components/Toast";

/** `firm`: only shown to people with several workspaces or on the Firm plan. */
type NavItem = { to: string; label: string; icon: IconName; firm?: boolean };

const navGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: "home" },
      { to: "/worklist", label: "Worklist", icon: "list" },
      { to: "/firm", label: "Clients", icon: "briefcase", firm: true },
      { to: "/reports/monthly", label: "Monthly report", icon: "trend" },
    ],
  },
  {
    label: "Receivables",
    items: [
      { to: "/invoices", label: "Invoices", icon: "invoice" },
      { to: "/customers", label: "Customers", icon: "users" },
      { to: "/replies", label: "Replies", icon: "inbox" },
      { to: "/promises", label: "Promises", icon: "handshake" },
      { to: "/disputes", label: "Disputes", icon: "alert" },
    ],
  },
  {
    label: "Cash & risk",
    items: [
      { to: "/cash", label: "Cash", icon: "cash" },
      { to: "/credit", label: "Credit", icon: "shield" },
      { to: "/forecast", label: "Forecast", icon: "forecast" },
      { to: "/analytics", label: "Analytics", icon: "chart" },
    ],
  },
  {
    label: "Automation",
    items: [
      { to: "/workflows", label: "Workflows", icon: "flow" },
      { to: "/templates", label: "Templates", icon: "mail" },
      { to: "/activity", label: "Activity", icon: "activity" },
    ],
  },
];

const navItems: NavItem[] = [...navGroups.flatMap((g) => g.items), { to: "/settings", label: "Settings", icon: "settings" }];

function initials(nameOrEmail: string) {
  const base = nameOrEmail.includes("@") ? nameOrEmail.split("@")[0] : nameOrEmail;
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "U";
}

function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    try {
      await logout();
    } finally {
      queryClient.clear(); // drop every cached response from this session
      navigate("/login", { replace: true });
    }
  };
}

/** Closes a popover on outside click or Escape. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function WorkspaceSwitcher({ onSwitched }: { onSwitched?: () => void }) {
  const me = useMe();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { data } = useQuery({
    queryKey: ["organizations"],
    queryFn: getOrganizations,
    enabled: me.user.organizationCount > 1,
    staleTime: 60_000,
  });
  const name = me.tenant?.name ?? "Your workspace";
  if (me.user.organizationCount <= 1 || !data) {
    return (
      <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.04] px-3 py-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-emerald-400 to-teal-500 text-[10px] font-bold text-white">
          {initials(name)}
        </span>
        <div className="min-w-0">
          <div className="truncate text-[12.5px] font-medium text-white/90">{name}</div>
          <div className="text-[10.5px] text-white/40">Workspace</div>
        </div>
      </div>
    );
  }
  return (
    <select
      aria-label="Switch workspace"
      className="mt-4 w-full rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-[12.5px] font-medium text-white/90 outline-none focus:border-white/25 [&>option]:text-ink"
      value={me.tenant?.id}
      onChange={async (e) => {
        try {
          await switchOrganization(e.target.value);
          queryClient.clear();
          navigate("/dashboard", { replace: true });
          onSwitched?.();
        } catch (err) {
          showToast((err as Error).message, "error");
        }
      }}
    >
      {data.organizations.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
}

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("ac-theme", next ? "dark" : "light");
    setDark(next);
  };
  return { dark, toggle };
}

function NavItemLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "group relative flex items-center gap-3 rounded-lg px-3 py-[7px] text-[13px] font-medium transition-colors",
          isActive ? "bg-white/[0.08] text-white" : "text-white/55 hover:bg-white/[0.04] hover:text-white/90",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary shadow-[0_0_12px_rgb(var(--color-primary))]" />}
          <Icon name={item.icon} className={cn("h-[17px] w-[17px]", isActive ? "text-primary brightness-150" : "text-white/40 group-hover:text-white/70")} />
          {item.label}
        </>
      )}
    </NavLink>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const me = useMe();
  const showFirm = me.user.organizationCount > 1 || me.tenant?.plan === "agency";
  const signOut = useSignOut();
  const branding = me.tenant?.branding ?? {};
  const appName = branding.appName || "AutoCollect AI";

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden">
      {/* soft brand glow behind the logo */}
      <div className="pointer-events-none absolute -left-16 -top-24 h-64 w-64 rounded-full bg-primary/25 blur-3xl" />
      <div className="relative px-5 pb-4 pt-5">
        {branding.logoUrl ? (
          <img src={branding.logoUrl} alt={appName} className="h-7 w-auto max-w-[180px]" />
        ) : (
          <div className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-white">
            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-primary to-[rgb(var(--color-primary)/0.6)] shadow-glow">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 17l5-5 3.5 3.5L20 8" />
                <path d="M15 8h5v5" />
              </svg>
            </span>
            <span className="truncate">{appName}</span>
          </div>
        )}
        <WorkspaceSwitcher onSwitched={onNavigate} />
      </div>
      <nav className="relative flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3 pb-4 pt-2 [scrollbar-color:rgb(255_255_255/0.1)_transparent]" aria-label="Primary navigation">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/30">{group.label}</div>
            <div className="flex flex-col gap-0.5">
              {group.items.filter((item) => !item.firm || showFirm).map((item) => (
                <NavItemLink key={item.to} item={item} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="relative shrink-0 border-t border-white/[0.06] px-3 py-3">
        <div className="flex items-center gap-1">
          <div className="flex-1">
            <NavItemLink item={{ to: "/settings", label: "Settings", icon: "settings" }} onNavigate={onNavigate} />
          </div>
          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            title="Sign out"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition hover:bg-white/[0.06] hover:text-white/90"
          >
            <Icon name="logout" className="h-4 w-4" />
          </button>
        </div>
        <CreditMeter />
      </div>
    </div>
  );
}

/** Reminder credits left this period, as a compact meter at the foot of the rail. */
function CreditMeter() {
  const me = useMe();
  const t = me.tenant;
  if (!t || !t.creditsPerMonth) return null;
  const pct = Math.max(0, Math.min(100, Math.round((t.creditBalance / t.creditsPerMonth) * 100)));
  const low = pct <= 10;
  return (
    <NavLink to="/settings?tab=billing" className="mt-2 block rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 transition hover:bg-white/[0.06]">
      <div className="flex items-center justify-between text-[11.5px]">
        <span className="font-medium text-white/70">Reminder credits</span>
        <span className="tnum text-white/50">
          {t.creditBalance.toLocaleString()} / {t.creditsPerMonth.toLocaleString()}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={cn("h-full rounded-full transition-all", low ? "bg-rose-400" : "bg-gradient-to-r from-emerald-400 to-teal-300")}
          style={{ width: `${Math.max(pct, 3)}%` }}
        />
      </div>
    </NavLink>
  );
}

function CommandPalette() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [hits, setHits] = useState<{ label: string; to: string; kind: string; icon: IconName }[]>([]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    };
    const openSearch = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("autocollect:search", openSearch);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("autocollect:search", openSearch);
    };
  }, []);
  useEffect(() => {
    setActive(0);
    if (!open || q.trim().length < 2) {
      const needle = q.trim().toLowerCase();
      setHits(
        navItems
          .filter((item) => !needle || item.label.toLowerCase().includes(needle))
          .map((item) => ({ label: item.label, to: item.to, kind: "Page", icon: item.icon })),
      );
      return;
    }
    const handle = setTimeout(() => {
      searchWorkspace(q.trim())
        .then((res) => {
          setHits([
            ...res.customers.map((c) => ({ label: c.name ?? "Customer", to: `/customers/${c.id}`, kind: "Customer", icon: "users" as IconName })),
            ...res.invoices.map((i) => ({ label: i.external_id ?? "Invoice", to: `/invoices/${i.id}`, kind: "Invoice", icon: "invoice" as IconName })),
          ]);
        })
        .catch(() => setHits([]));
    }, 150);
    return () => clearTimeout(handle);
  }, [q, open]);
  if (!open) return null;
  const go = (to: string) => {
    setOpen(false);
    setQ("");
    navigate(to);
  };
  return (
    <div className="fixed inset-0 z-50 flex animate-fade items-start justify-center bg-navy/50 p-4 pt-[12vh] backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div role="dialog" aria-label="Search" className="w-full max-w-xl animate-pop overflow-hidden rounded-2xl border border-line bg-surface shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Icon name="search" className="text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              if (e.key === "Enter" && hits[active]) go(hits[active].to);
            }}
            placeholder="Search customers, invoices or jump to a page…"
            className="h-14 w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
          />
          <kbd className="rounded-md border border-line bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-muted">ESC</kbd>
        </div>
        <ul className="max-h-80 overflow-auto p-2">
          {hits.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">No matches.</li>}
          {hits.map((hit, i) => (
            <li key={hit.to + hit.label}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm", i === active ? "bg-primary/[0.08] text-ink" : "text-ink/80")}
                onClick={() => go(hit.to)}
              >
                <span className={cn("flex h-7 w-7 items-center justify-center rounded-md", i === active ? "bg-primary text-white" : "bg-subtle text-muted")}>
                  <Icon name={hit.icon} className="h-4 w-4" />
                </span>
                <span className="flex-1 truncate font-medium">{hit.label}</span>
                <span className="text-[11px] text-muted">{hit.kind}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-4 border-t border-line bg-subtle/60 px-4 py-2 text-[11px] text-muted">
          <span><kbd className="font-sans">↑↓</kbd> navigate</span>
          <span><kbd className="font-sans">↵</kbd> open</span>
          <span className="ml-auto">Ctrl / ⌘ K</span>
        </div>
      </div>
    </div>
  );
}

function NotificationBell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const notes = useQuery({ queryKey: ["notifications"], queryFn: getNotifications, refetchInterval: 60_000 });
  const all = notes.data?.notifications ?? [];
  const unread = all.filter((n) => !n.read_at);
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-label={unread.length ? `${unread.length} unread notifications` : "Notifications"}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-subtle hover:text-ink"
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name="bell" />
        {unread.length > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9.5px] font-bold text-white ring-2 ring-surface">
            {unread.length > 9 ? "9+" : unread.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 animate-pop overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="text-sm font-semibold">Alerts</span>
            {unread.length > 0 && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">{unread.length} new</span>}
          </div>
          <div className="max-h-96 overflow-auto p-1.5">
            {all.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-muted">You're all caught up.</p>
            ) : (
              all.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className="flex w-full gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-subtle"
                  onClick={() => {
                    void markNotificationRead(n.id).then(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }));
                    setOpen(false);
                    if (n.href) navigate(n.href);
                  }}
                >
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-line" : "bg-primary")} />
                  <span className="min-w-0">
                    <span className={cn("block text-[13px]", n.read_at ? "text-muted" : "font-medium text-ink")}>{n.title}</span>
                    {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-muted">{n.body}</span>}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const me = useMe();
  const signOut = useSignOut();
  const { dark, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const name = me.user.displayName || me.user.email;
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 transition hover:bg-subtle"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-primary to-fuchsia-500 text-[11px] font-bold text-white">
          {initials(name)}
        </span>
        <span className="hidden max-w-[140px] truncate text-[13px] font-medium text-ink sm:block">{me.user.displayName || me.user.email.split("@")[0]}</span>
        <Icon name="chevronDown" className="hidden h-3.5 w-3.5 text-muted sm:block" />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-64 animate-pop overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-lift">
          <div className="px-3 py-2.5">
            <div className="truncate text-sm font-semibold text-ink">{name}</div>
            {me.user.displayName && <div className="truncate text-xs text-muted">{me.user.email}</div>}
            <span className="mt-1.5 inline-block rounded-full bg-subtle px-2 py-0.5 text-[10.5px] font-medium capitalize text-muted">{me.user.role}</span>
          </div>
          <div className="my-1 h-px bg-line" />
          <NavLink to="/settings?tab=account" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-ink hover:bg-subtle">
            <Icon name="user" className="h-4 w-4 text-muted" /> Account settings
          </NavLink>
          <button type="button" onClick={toggle} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-ink hover:bg-subtle" aria-pressed={dark}>
            <Icon name={dark ? "sun" : "moon"} className="h-4 w-4 text-muted" /> {dark ? "Light mode" : "Dark mode"}
          </button>
          <div className="my-1 h-px bg-line" />
          <button type="button" onClick={signOut} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-danger hover:bg-danger/5">
            <Icon name="logout" className="h-4 w-4" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function TopBar({ onMenu }: { onMenu: () => void }) {
  const location = useLocation();
  const current = navItems.find((n) => location.pathname.startsWith(n.to));
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line/80 bg-bg/75 px-4 backdrop-blur-xl sm:px-8 lg:px-10 print:hidden">
      <button type="button" onClick={onMenu} aria-label="Open navigation" aria-controls="mobile-navigation" className="flex h-9 w-9 items-center justify-center rounded-lg text-ink hover:bg-subtle lg:hidden">
        <Icon name="menu" />
      </button>
      <div className="hidden items-center gap-2 text-[13px] md:flex">
        <span className="text-muted">Workspace</span>
        <span className="text-line">/</span>
        <span className="font-medium text-ink">{current?.label ?? "Overview"}</span>
      </div>
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("autocollect:search"))}
        aria-label="Search"
        className="ml-auto flex h-9 w-full max-w-[320px] items-center gap-2.5 rounded-lg border border-line bg-surface px-3 text-left text-[13px] text-muted shadow-card transition hover:border-ink/20"
      >
        <Icon name="search" className="h-4 w-4" />
        <span className="flex-1 truncate">Search customers, invoices…</span>
        <kbd className="hidden rounded border border-line bg-subtle px-1.5 py-px text-[10px] font-medium sm:block">Ctrl K</kbd>
      </button>
      <NotificationBell />
      <div className="h-6 w-px bg-line" />
      <UserMenu />
    </header>
  );
}

export function Layout() {
  const me = useMe();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const needsSetup = me.tenant && (me.tenant.hasUnapprovedTemplates || !me.tenant.workflowEnabled);
  const isAdmin = me.user.role === "owner" || me.user.role === "admin";
  const rgb = hexToRgbTriple(me.tenant?.branding?.primaryColor);
  const lowCredits = me.tenant && me.tenant.creditBalance <= Math.max(5, Math.floor(me.tenant.creditsPerMonth * 0.1));

  useEffect(() => {
    const root = document.documentElement;
    if (rgb) {
      root.style.setProperty("--color-primary", rgb);
      root.style.setProperty("--color-primary-hover", rgb);
    } else {
      root.style.removeProperty("--color-primary");
      root.style.removeProperty("--color-primary-hover");
    }
  }, [rgb]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileNavOpen(false);
    document.addEventListener("keydown", onKey);
    // Keep the page behind the drawer from scrolling while it is open.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileNavOpen]);

  return (
    <div className="min-h-screen bg-bg print:bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] shrink-0 flex-col bg-rail lg:flex print:!hidden">
        <SidebarContent />
      </aside>

      {mobileNavOpen && (
        <>
          <button type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} className="fixed inset-0 z-40 animate-fade bg-navy/60 backdrop-blur-sm lg:hidden" />
          <aside id="mobile-navigation" className="fixed inset-y-0 left-0 z-50 flex w-[min(84vw,280px)] flex-col bg-rail shadow-lift lg:hidden">
            <button type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} className="absolute right-3 top-5 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-white/60 hover:bg-white/10">
              <Icon name="close" className="h-4 w-4" />
            </button>
            <SidebarContent onNavigate={() => setMobileNavOpen(false)} />
          </aside>
        </>
      )}

      <div className="min-h-screen lg:ml-[248px] print:!ml-0">
        <TopBar onMenu={() => setMobileNavOpen(true)} />
        <main id="main">
          {needsSetup && isAdmin && (
            <div className="mx-4 mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-primary/20 print:hidden bg-gradient-to-r from-primary/[0.08] via-primary/[0.04] to-transparent px-4 py-3 text-[13px] sm:mx-8 lg:mx-10">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Icon name="spark" className="h-4 w-4" />
              </span>
              <span className="font-semibold text-ink">Finish setup to start collecting automatically</span>
              <span className="text-muted">{me.tenant!.hasUnapprovedTemplates ? "Approve your reminder templates." : "Turn on your reminder workflow."}</span>
              <NavLink
                to={me.tenant!.hasUnapprovedTemplates ? "/templates" : "/workflows"}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white shadow-sm hover:bg-primary-hover sm:ml-auto"
              >
                Complete setup <Icon name="arrowRight" className="h-3.5 w-3.5" />
              </NavLink>
            </div>
          )}
          {lowCredits && !needsSetup && (
            <div className="mx-4 mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-warning/25 bg-warning/[0.08] print:hidden px-4 py-3 text-[13px] text-warning sm:mx-8 lg:mx-10">
              <Icon name="alert" className="h-4 w-4" />
              <span className="font-medium">
                {me.tenant!.creditBalance === 0 ? "You're out of reminder credits — reminders are paused." : `Only ${me.tenant!.creditBalance} reminder credits left.`}
              </span>
              {isAdmin && (
                <NavLink to="/settings?tab=billing" className="font-semibold underline underline-offset-2 sm:ml-auto">
                  Upgrade plan
                </NavLink>
              )}
            </div>
          )}
          <div className="mx-auto max-w-[1400px] p-4 pb-16 pt-7 sm:px-8 lg:px-10">
            <Outlet />
          </div>
        </main>
        <CommandPalette />
      </div>
    </div>
  );
}
