// The clickable CRM: a quiet sidebar, the content on a raised panel, peek panels on its right edge, the palette and
// the shortcut sheet on top. Demo-only controls sit in a separate dock, never in the product chrome.
import { motion } from "motion/react";
import { type ReactNode } from "react";
import { LayerRoot } from "../components/float";
import { Toaster } from "../components/overlays";
import { useStore } from "../lib/store";
import { CommandPalette } from "./CommandPalette";
import { DemoDock } from "./DemoDock";
import { ShortcutSheet, useGlobalKeys } from "./keys";
import { useLiveFeed } from "./live";
import { MobileNav } from "./MobileNav";
import { ModalSheets, Panels } from "./panels/Panels";
import { Sidebar } from "./Sidebar";
import { Applications } from "./views/apps/Applications";
import { Email } from "./views/Email";
import { EventPage } from "./views/events/EventPage";
import { Events } from "./views/events/Events";
import { Forms } from "./views/Forms";
import { JuryShell } from "./views/jury/Jury";
import { Meetings } from "./views/Meetings";
import { Notifications } from "./views/Notifications";
import { OrgCard } from "./views/org/OrgCard";
import { Orgs } from "./views/orgs/Orgs";
import { People } from "./views/People";
import { Settings } from "./views/Settings";
import { Tasks } from "./views/Tasks";
import { Today } from "./views/today/Today";

function View() {
  const route = useStore((s) => s.route);
  switch (route.page) {
    case "today":
      return <Today />;
    case "notifications":
      return <Notifications />;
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
    case "settings":
      return <Settings />;
    case "jury":
      return <Today />;
  }
}

/** Pages swap at once and settle in quickly: no blank gap between two screens. */
function PageSwap({ children }: { children: ReactNode }) {
  const route = useStore((s) => s.route);
  return (
    <motion.div key={`${route.page}-${route.id ?? ""}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: [0, 0, 0.38, 0.9] }} className="min-h-full">
      {children}
    </motion.div>
  );
}

/**
 * `embedded`: rendered inside the concept page's tour frame (a scaled box). The layout is then always the desktop one
 * and global shortcuts stay off, so the page around it keeps its keyboard.
 */
export function DemoApp({ embedded = false }: { embedded?: boolean }) {
  useLiveFeed();
  useGlobalKeys(!embedded);
  const role = useStore((s) => s.role);
  const density = useStore((s) => s.density);
  // In the proposal's frame the dock only appears while the guided tour plays (it switches roles there).
  const dock = useStore((s) => !embedded || s.tour);

  if (role === "jury") {
    return (
      <LayerRoot className={`${embedded ? "h-full" : "h-dvh"} overflow-hidden bg-background font-sans text-foreground`} tourRoot={embedded}>
        <JuryShell embedded={embedded} />
        {dock && <DemoDock className="left-4" />}
        <Toaster />
      </LayerRoot>
    );
  }

  return (
    <LayerRoot className={`${embedded ? "h-full" : "h-dvh"} overflow-hidden bg-sidebar font-sans text-foreground`} tourRoot={embedded}>
      <div className="flex h-full" data-density={density}>
        <aside className={`${embedded ? "flex" : "hidden lg:flex"} w-60 shrink-0 flex-col`}>
          <Sidebar />
        </aside>
        <div className={`flex min-w-0 flex-1 flex-col ${embedded ? "py-2 pr-2" : "lg:py-2 lg:pr-2"}`}>
          <div className={`relative flex min-h-0 flex-1 flex-col overflow-hidden bg-background ${embedded ? "rounded-xl border border-border shadow-raised" : "lg:rounded-xl lg:border lg:border-border lg:shadow-raised"}`}>
            <main id="demo-main" className="panel-scroll min-h-0 flex-1 overflow-y-auto pb-16">
              <PageSwap>
                <View />
              </PageSwap>
            </main>
            <Panels />
          </div>
        </div>
      </div>
      {!embedded && <MobileNav />}
      <ModalSheets />
      <CommandPalette />
      <ShortcutSheet />
      {dock && <DemoDock />}
      <Toaster />
    </LayerRoot>
  );
}
