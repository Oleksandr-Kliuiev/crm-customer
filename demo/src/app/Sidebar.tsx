// Navigation per design-system §3.1–3.2: search and «+ Ny» on top; I dag · Varsler · Oppgaver; CRM, Arbeid, Verktøy;
// Favoritter; settings and the user menu (appearance, language, density, shortcuts) at the bottom.
import { motion } from "motion/react";
import {
  Bell,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronsUpDown,
  ClipboardList,
  House,
  Keyboard,
  ListChecks,
  ListFilter,
  LogOut,
  Mail,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings,
  SquareKanban,
  UsersRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { Menu, MenuItem, MenuLabel, MenuSeparator, Tooltip } from "../components/float";
import { Avatar, Kbd } from "../components/ui";
import { useL } from "../i18n/l";
import { dayDiff } from "../lib/format";
import { applyTheme, go, openSheet, type Page, resetDemo, setDensity, setHelp, setLang, setPalette, showConcept, useStore } from "../lib/store";
import { myId } from "../lib/work";

interface Item {
  page: Page;
  label: string;
  icon: ReactNode;
  count?: number;
  accent?: boolean;
}

function NavItem({ it, onNavigate }: { it: Item; onNavigate?: () => void }) {
  const route = useStore((s) => s.route);
  const active = route.page === it.page || (route.page === "org" && it.page === "orgs") || (route.page === "event" && it.page === "events");
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      data-tour={`nav-${it.page}`}
      onClick={() => {
        go({ page: it.page });
        onNavigate?.();
      }}
      className={`focus-ring-inset group relative flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-sm transition-colors duration-100 ${active ? "bg-sidebar-accent font-medium text-foreground" : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground"}`}
    >
      {active && <motion.span layoutId="nav-bar" className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-foreground" transition={{ type: "spring", stiffness: 600, damping: 44 }} />}
      <span className={active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"}>{it.icon}</span>
      <span className="min-w-0 flex-1 truncate">{it.label}</span>
      {!!it.count && (
        <span className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-medium tnum ${it.accent ? "bg-info text-info-foreground" : "text-muted-foreground"}`}>{it.count}</span>
      )}
    </button>
  );
}

function Group({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-px">
      {label && <p className="px-2 pt-1 pb-1 text-xs font-medium text-muted-foreground/90">{label}</p>}
      {children}
    </div>
  );
}

export function UserMenu() {
  const l = useL();
  const role = useStore((s) => s.role);
  const theme = useStore((s) => s.theme);
  const lang = useStore((s) => s.lang);
  const density = useStore((s) => s.density);
  const me = useStore((s) => s.db.staff.find((x) => x.id === (role === "jury" ? "j1" : myId())))!;
  const roleLabel = role === "admin" ? l("Administrator", "Administrator") : role === "jury" ? l("Jurymedlem (gjest)", "Jury member (guest)") : l("Rådgiver", "Advisor");
  return (
    <Menu
      label={l("Brukermeny", "User menu")}
      placement="top-start"
      width={236}
      trigger={(p) => (
        <button {...p} type="button" className="focus-ring-inset flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-sidebar-accent/70">
          <Avatar name={me.name} id={me.id} size={28} guest={me.guest} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{me.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{roleLabel}</span>
          </span>
          <ChevronsUpDown size={14} className="text-muted-foreground" />
        </button>
      )}
    >
      <MenuLabel>{l("Utseende", "Appearance")}</MenuLabel>
      {(
        [
          ["system", l("Følg systemet", "System")],
          ["light", l("Lyst", "Light")],
          ["dark", l("Mørkt", "Dark")],
        ] as const
      ).map(([v, label]) => (
        <MenuItem key={v} checked={theme === v} keepOpen onSelect={() => applyTheme(v)}>
          {label}
        </MenuItem>
      ))}
      <MenuSeparator />
      <MenuLabel>{l("Språk", "Language")}</MenuLabel>
      <MenuItem checked={lang === "nb"} keepOpen onSelect={() => setLang("nb")}>
        Norsk bokmål
      </MenuItem>
      <MenuItem checked={lang === "en"} keepOpen onSelect={() => setLang("en")}>
        English
      </MenuItem>
      <MenuSeparator />
      <MenuLabel>{l("Tetthet i tabeller", "Table density")}</MenuLabel>
      <MenuItem checked={density === "comfortable"} keepOpen onSelect={() => setDensity("comfortable")}>
        {l("Standard", "Standard")}
      </MenuItem>
      <MenuItem checked={density === "compact"} keepOpen onSelect={() => setDensity("compact")}>
        {l("Kompakt", "Compact")}
      </MenuItem>
      <MenuSeparator />
      <MenuItem icon={<Keyboard size={15} />} kbd="?" onSelect={() => setHelp(true)}>
        {l("Hurtigtaster", "Keyboard shortcuts")}
      </MenuItem>
      <MenuItem icon={<Settings size={15} />} onSelect={() => go({ page: "settings" })}>
        {l("Innstillinger", "Settings")}
      </MenuItem>
      <MenuItem icon={<LogOut size={15} />} disabled>
        {l("Logg ut", "Sign out")}
      </MenuItem>
    </Menu>
  );
}

function Workspace() {
  const l = useL();
  return (
    <Menu
      label={l("Arbeidsområde", "Workspace")}
      width={248}
      trigger={(p) => (
        <button {...p} type="button" className="focus-ring-inset flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left hover:bg-sidebar-accent/70">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-foreground text-[11px] font-semibold text-background">C</span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">CRM</span>
          <span className="rounded bg-warning-subtle px-1.5 py-px text-[10.5px] font-medium text-warning-subtle-foreground">Demo</span>
        </button>
      )}
    >
      <p className="px-2 py-1.5 text-xs leading-relaxed text-muted-foreground">{l("Demo med fiktive data. Alt du endrer, blir værende til du laster siden på nytt.", "Demo with fictional data. Your changes stay until you reload the page.")}</p>
      <MenuSeparator />
      <MenuItem icon={<RotateCcw size={15} />} onSelect={resetDemo}>
        {l("Tilbakestill demoen", "Reset the demo")}
      </MenuItem>
      <MenuItem icon={<Send size={15} className="rotate-180" />} onSelect={() => showConcept()}>
        {l("Tilbake til forslaget", "Back to the proposal")}
      </MenuItem>
    </Menu>
  );
}

export function NewMenu({ compact = false }: { compact?: boolean }) {
  const l = useL();
  return (
    <Menu
      label={l("Opprett", "Create")}
      width={232}
      trigger={(p) => (
        <Tooltip label={l("Ny", "New")} kbd="C">
          <button {...p} type="button" aria-label={l("Ny", "New")} className={`focus-ring inline-flex shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground shadow-raised hover:bg-accent ${compact ? "size-9" : "size-8"}`}>
            <Plus size={16} />
          </button>
        </Tooltip>
      )}
    >
      <MenuItem icon={<Building2 size={15} />} onSelect={() => openSheet({ kind: "neworg" })} hint={l("fra Brreg", "from Brreg")}>
        {l("Organisasjon", "Organisation")}
      </MenuItem>
      <MenuItem icon={<ListChecks size={15} />} onSelect={() => go({ page: "tasks", tab: "new" })}>
        {l("Oppgave", "Task")}
      </MenuItem>
      <MenuItem icon={<Mail size={15} />} onSelect={() => go({ page: "email", tab: "compose" })}>
        {l("Utsendelse", "Campaign")}
      </MenuItem>
    </Menu>
  );
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const l = useL();
  const role = useStore((s) => s.role);
  const db = useStore((s) => s.db);
  const me = myId();
  const unread = db.notices.filter((n) => !n.read).length;
  const due = db.tasks.filter((x) => x.assigneeId === me && !x.done && dayDiff(x.due) <= 0).length;
  const received = db.applications.filter((a) => a.stage === "received").length;
  const pending = db.submissions.filter((s) => s.status === "pending").length;
  const fav = db.orgs.find((o) => o.id === "o7");

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 px-2 pt-2 pb-1">
        <Workspace />
      </div>
      <div className="flex items-center gap-1.5 px-2 pb-2">
        <button
          type="button"
          onClick={() => setPalette(true)}
          aria-keyshortcuts="Control+K Meta+K"
          className="focus-ring flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-border bg-card px-2.5 text-[13px] text-muted-foreground shadow-raised hover:text-foreground"
        >
          <Search size={14} />
          <span className="flex-1 truncate text-left">{l("Søk …", "Search …")}</span>
          <span className="flex gap-0.5" aria-hidden="true">
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
        {role !== "jury" && <NewMenu />}
      </div>

      <nav aria-label={l("Hovedmeny", "Main menu")} className="panel-scroll flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 pt-1 pb-3">
        <Group>
          <NavItem it={{ page: "today", label: l("I dag", "Today"), icon: <House size={16} /> }} onNavigate={onNavigate} />
          <NavItem it={{ page: "notifications", label: l("Varsler", "Notifications"), icon: <Bell size={16} />, count: unread, accent: true }} onNavigate={onNavigate} />
          <NavItem it={{ page: "tasks", label: l("Oppgaver", "Tasks"), icon: <ListChecks size={16} />, count: due }} onNavigate={onNavigate} />
        </Group>
        <Group label="CRM">
          <NavItem it={{ page: "orgs", label: l("Organisasjoner", "Organisations"), icon: <Building2 size={16} /> }} onNavigate={onNavigate} />
          <NavItem it={{ page: "people", label: l("Personer", "People"), icon: <UsersRound size={16} /> }} onNavigate={onNavigate} />
        </Group>
        <Group label={l("Arbeid", "Work")}>
          <NavItem it={{ page: "apps", label: l("Søknader", "Applications"), icon: <SquareKanban size={16} />, count: received }} onNavigate={onNavigate} />
          <NavItem it={{ page: "events", label: l("Arrangementer", "Events"), icon: <CalendarDays size={16} /> }} onNavigate={onNavigate} />
          <NavItem it={{ page: "meetings", label: l("Møter", "Meetings"), icon: <CalendarClock size={16} /> }} onNavigate={onNavigate} />
        </Group>
        <Group label={l("Verktøy", "Tools")}>
          <NavItem it={{ page: "forms", label: l("Skjema", "Forms"), icon: <ClipboardList size={16} />, count: pending }} onNavigate={onNavigate} />
          <NavItem it={{ page: "email", label: l("E-post", "Email"), icon: <Mail size={16} /> }} onNavigate={onNavigate} />
        </Group>
        <Group label={l("Favoritter", "Favourites")}>
          <button type="button" onClick={() => (go({ page: "orgs", tab: "aquaGrowth" }), onNavigate?.())} className="focus-ring-inset flex h-8 items-center gap-2.5 rounded-md px-2 text-left text-sm text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground">
            <ListFilter size={16} />
            <span className="truncate">{l("Havbruk i vekst", "Aquaculture, growth")}</span>
          </button>
          {fav && (
            <button type="button" onClick={() => (go({ page: "org", id: fav.id }), onNavigate?.())} className="focus-ring-inset flex h-8 items-center gap-2.5 rounded-md px-2 text-left text-sm text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground">
              <Avatar name={fav.name} id={fav.id} size={16} square />
              <span className="truncate">{fav.name}</span>
            </button>
          )}
          <button type="button" onClick={() => (go({ page: "event", id: "e1" }), onNavigate?.())} className="focus-ring-inset flex h-8 items-center gap-2.5 rounded-md px-2 text-left text-sm text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground">
            <CalendarDays size={16} />
            <span className="truncate">{l("Frokostmøte i morgen", "Breakfast meeting tomorrow")}</span>
          </button>
        </Group>
      </nav>

      <div className="flex flex-col gap-px border-t border-border px-2 py-2">
        <NavItem it={{ page: "settings", label: l("Innstillinger", "Settings"), icon: <Settings size={16} /> }} onNavigate={onNavigate} />
        <UserMenu />
      </div>
    </div>
  );
}
