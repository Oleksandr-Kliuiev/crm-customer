// Demo controls live outside the product chrome: a small dock in the bottom-left corner with the role switch, a demo
// menu (live events, theme, language, reset) and the way back to the proposal. The product itself has none of these.
import { ArrowLeft, ChevronUp, RotateCcw } from "lucide-react";
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "../components/float";
import type { RoleKey } from "../data/types";
import { useL } from "../i18n/l";
import { applyTheme, resetDemo, setLang, setLive, setRole, showConcept, useStore } from "../lib/store";

function useIsDark(): boolean {
  const theme = useStore((s) => s.theme);
  return theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
}

export function RoleMenu({ inline = false }: { inline?: boolean }) {
  const l = useL();
  const role = useStore((s) => s.role);
  const labels: Record<RoleKey, string> = { advisor: l("Rådgiver", "Advisor"), admin: l("Administrator", "Administrator"), jury: l("Jurymedlem (gjest)", "Jury member (guest)") };
  return (
    <Menu
      label={l("Vis som", "View as")}
      placement={inline ? "bottom-start" : "top-start"}
      width={236}
      trigger={(p) => (
        <button {...p} type="button" data-tour="role-select" className={`focus-ring inline-flex items-center gap-1.5 rounded-full px-2.5 text-[13px] hover:bg-accent ${inline ? "h-9 w-full justify-between border border-border" : "h-8"}`}>
          <span className="text-muted-foreground">{l("Vis som", "View as")}</span>
          <span className="font-medium">{labels[role]}</span>
          <ChevronUp size={13} className="text-muted-foreground" />
        </button>
      )}
    >
      <MenuLabel>{l("Prøv systemet som", "Try the system as")}</MenuLabel>
      {(["advisor", "admin", "jury"] as RoleKey[]).map((r) => (
        <MenuItem key={r} checked={role === r} onSelect={() => setRole(r)} hint={r === "jury" ? l("egen visning", "own view") : undefined}>
          {labels[r]}
        </MenuItem>
      ))}
    </Menu>
  );
}

export function DemoDock({ className = "left-[256px]" }: { className?: string }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const live = useStore((s) => s.live);
  const dark = useIsDark();
  return (
    <div className={`pointer-events-none absolute bottom-4 z-[55] hidden lg:flex ${className}`}>
      <div role="toolbar" aria-label={l("Demokontroller", "Demo controls")} className="pointer-events-auto flex h-10 items-center gap-0.5 rounded-full border border-border bg-popover/92 px-1.5 text-popover-foreground shadow-overlay backdrop-blur-md">
        <Menu
          label={l("Demo", "Demo")}
          placement="top-start"
          width={248}
          trigger={(p) => (
            <button {...p} type="button" className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium hover:bg-accent">
              <span className="relative inline-flex size-2">
                {live && <span className="live-ping absolute inset-0 rounded-full bg-warning" />}
                <span className="relative size-2 rounded-full bg-warning" />
              </span>
              Demo
            </button>
          )}
        >
          <p className="px-2 py-1.5 text-xs leading-relaxed text-muted-foreground">{l("Alle navn og tall er fiktive. Endringer blir værende til du laster siden på nytt.", "All names and numbers are fictional. Changes stay until you reload the page.")}</p>
          <MenuSeparator />
          <MenuItem checked={live} keepOpen onSelect={() => setLive(!live)} hint={l("påmeldinger, klikk", "sign-ups, clicks")}>
            {l("Live-hendelser", "Live events")}
          </MenuItem>
          <MenuItem checked={dark} keepOpen onSelect={() => applyTheme(dark ? "light" : "dark")}>
            {l("Mørkt tema", "Dark theme")}
          </MenuItem>
          <MenuItem checked={lang === "en"} keepOpen onSelect={() => setLang(lang === "nb" ? "en" : "nb")}>
            English
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={<RotateCcw size={15} />} onSelect={resetDemo}>
            {l("Tilbakestill demoen", "Reset the demo")}
          </MenuItem>
        </Menu>
        <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
        <RoleMenu />
        <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
        <button type="button" onClick={() => showConcept()} className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium hover:bg-accent">
          <ArrowLeft size={14} /> {l("Forslaget", "Proposal")}
        </button>
      </div>
    </div>
  );
}
