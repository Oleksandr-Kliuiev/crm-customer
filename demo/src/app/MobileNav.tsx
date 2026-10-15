// Below 1024 px (design-system §3.1): a bottom bar «I dag · Søk · + Ny · Oppgaver · Meny»; Meny opens the full
// navigation in a drawer, together with the demo controls that sit in the dock on larger screens.
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, House, ListChecks, Menu as MenuIcon, Search } from "lucide-react";
import { useState } from "react";
import { useL } from "../i18n/l";
import { go, setPalette, showConcept, useStore } from "../lib/store";
import { RoleMenu } from "./DemoDock";
import { NewMenu, Sidebar } from "./Sidebar";

export function MobileNav() {
  const l = useL();
  const route = useStore((s) => s.route);
  const [open, setOpen] = useState(false);
  const item = (active: boolean) => `focus-ring flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${active ? "font-medium text-foreground" : "text-muted-foreground"}`;
  return (
    <>
      <nav aria-label={l("Hovedmeny", "Main menu")} className="absolute inset-x-0 bottom-0 z-30 flex items-center border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <button type="button" className={item(route.page === "today")} onClick={() => go({ page: "today" })}>
          <House size={20} />
          {l("I dag", "Today")}
        </button>
        <button type="button" className={item(false)} onClick={() => setPalette(true)}>
          <Search size={20} />
          {l("Søk", "Search")}
        </button>
        <span className="flex flex-1 justify-center">
          <NewMenu compact />
        </span>
        <button type="button" className={item(route.page === "tasks")} onClick={() => go({ page: "tasks" })}>
          <ListChecks size={20} />
          {l("Oppgaver", "Tasks")}
        </button>
        <button type="button" className={item(open)} onClick={() => setOpen(true)} aria-expanded={open}>
          <MenuIcon size={20} />
          {l("Meny", "Menu")}
        </button>
      </nav>
      <AnimatePresence>
        {open && (
          <div className="absolute inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={l("Meny", "Menu")}>
            <motion.div className="absolute inset-0 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside
              className="absolute top-0 bottom-0 left-0 flex w-[min(300px,86vw)] flex-col bg-sidebar shadow-overlay"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 40 }}
            >
              <div className="min-h-0 flex-1">
                <Sidebar onNavigate={() => setOpen(false)} />
              </div>
              <div className="flex flex-col gap-2 border-t border-border p-3">
                <p className="text-xs text-muted-foreground">{l("Demo · fiktive data", "Demo · fictional data")}</p>
                <RoleMenu inline />
                <button type="button" onClick={() => showConcept()} className="focus-ring inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border text-[13px] font-medium hover:bg-accent">
                  <ArrowLeft size={14} /> {l("Tilbake til forslaget", "Back to the proposal")}
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
