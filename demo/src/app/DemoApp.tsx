// The clickable CRM: sidebar, top bar, the current view and the overlays.
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Toaster } from "../components/overlays";
import { Avatar } from "../components/ui";
import { useT } from "../i18n/strings";
import type { RoleKey } from "../data/types";
import { setRole, showConcept, useStore } from "../lib/store";
import { CommandPalette } from "./CommandPalette";
import { useLiveFeed } from "./live";
import { Sheets } from "./sheets/Sheets";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { Applications } from "./views/Applications";
import { Email } from "./views/Email";
import { EventPage } from "./views/EventPage";
import { Events } from "./views/Events";
import { Forms } from "./views/Forms";
import { Jury } from "./views/Jury";
import { People, Tasks } from "./views/Lists";
import { Meetings } from "./views/Meetings";
import { OrgCard } from "./views/OrgCard";
import { Orgs } from "./views/Orgs";
import { Today } from "./views/Today";

function View() {
  const route = useStore((s) => s.route);
  switch (route.page) {
    case "today":
      return <Today />;
    case "orgs":
      return <Orgs />;
    case "org":
      return <OrgCard id={route.id ?? ""} />;
    case "people":
      return <People />;
    case "apps":
      return <Applications />;
    case "events":
      return <Events />;
    case "event":
      return <EventPage id={route.id ?? ""} />;
    case "forms":
      return <Forms />;
    case "email":
      return <Email />;
    case "meetings":
      return <Meetings />;
    case "tasks":
      return <Tasks />;
    case "jury":
      return <Jury />;
  }
}

function Brand() {
  const t = useT();
  return (
    <div className="flex h-14 items-center gap-2.5 border-b border-border px-4">
      <span className="inline-flex size-7 items-center justify-center rounded-lg bg-primary text-[13px] font-bold text-primary-foreground">C</span>
      <span className="font-semibold">CRM</span>
      <span className="ml-auto rounded-md bg-warning-subtle px-1.5 py-0.5 text-[10px] font-semibold text-warning-subtle-foreground">{t("demo.badge")}</span>
    </div>
  );
}

function Me() {
  const role = useStore((s) => s.role);
  const staff = useStore((s) => s.db.staff);
  const t = useT();
  const id = role === "admin" ? "s2" : role === "jury" ? "j1" : "s1";
  const me = staff.find((s) => s.id === id)!;
  return (
    <div className="mt-auto flex items-center gap-2.5 border-t border-border px-4 py-3">
      <Avatar name={me.name} hue={me.hue} size={30} guest={me.guest} />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{me.name}</p>
        <p className="truncate text-xs text-muted-foreground">{t(`role.${role}`)}</p>
      </div>
    </div>
  );
}

/** On phones the top bar has no room for the role switch and the way back to the concept. */
function MobileExtras({ onDone }: { onDone: () => void }) {
  const t = useT();
  const role = useStore((s) => s.role);
  return (
    <div className="flex flex-col gap-2 border-t border-border px-4 py-3">
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        {t("top.role")}
        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value as RoleKey);
            onDone();
          }}
          className="h-9 rounded-lg border border-input bg-transparent px-2 text-sm text-foreground"
        >
          <option value="advisor">{t("role.advisor")}</option>
          <option value="admin">{t("role.admin")}</option>
          <option value="jury">{t("role.jury")}</option>
        </select>
      </label>
      <button type="button" onClick={() => showConcept()} className="h-9 rounded-lg border border-border text-sm font-medium hover:bg-accent">
        ← {t("top.back")}
      </button>
    </div>
  );
}

/**
 * `embedded`: rendered inside the concept page's tour frame (a transformed box, so its fixed overlays stay inside it).
 * The layout is then always the desktop one and the main area scrolls on its own instead of the window.
 */
export function DemoApp({ embedded = false }: { embedded?: boolean }) {
  useLiveFeed();
  const route = useStore((s) => s.route);
  const role = useStore((s) => s.role);
  const [menu, setMenu] = useState(false);

  return (
    <div className={embedded ? "flex h-full bg-background text-foreground" : "flex min-h-screen bg-background"}>
      <aside className={embedded ? "flex h-full w-60 shrink-0 flex-col border-r border-border bg-sidebar" : "sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border bg-sidebar lg:flex"}>
        <Brand />
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          <Sidebar />
        </div>
        <Me />
      </aside>

      {!embedded && (
        <AnimatePresence>
          {menu && (
            <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
              <motion.div className="absolute inset-0 bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenu(false)} />
              <motion.aside
                className="absolute top-0 bottom-0 left-0 flex w-64 flex-col border-r border-border bg-sidebar"
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 380, damping: 36 }}
              >
                <Brand />
                <Sidebar onNavigate={() => setMenu(false)} />
                <MobileExtras onDone={() => setMenu(false)} />
                <Me />
              </motion.aside>
            </div>
          )}
        </AnimatePresence>
      )}

      <div className={embedded ? "flex h-full min-w-0 flex-1 flex-col" : "flex min-w-0 flex-1 flex-col"}>
        <Topbar onMenu={() => setMenu(true)} embedded={embedded} />
        <main id="demo-main" className={embedded ? "scrollbar-thin min-h-0 min-w-0 flex-1 overflow-y-auto px-8 py-6" : "min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8"}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${role}-${route.page}-${route.id ?? ""}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
            >
              <View />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <Sheets />
      <CommandPalette shortcut={!embedded} />
      <Toaster />
    </div>
  );
}
