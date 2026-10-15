// Global keyboard (design-system §3.4): ⌘/Ctrl K opens the palette, «?» the shortcut sheet, G then a letter jumps
// to a section. Single keys only fire outside fields and without modifiers.
import { useEffect } from "react";
import { Dialog } from "../components/overlays";
import { Kbd } from "../components/ui";
import { useL } from "../i18n/l";
import { getState, go, type Page, setHelp, setPalette, useStore } from "../lib/store";

const JUMPS: Record<string, Page> = { i: "today", v: "notifications", t: "tasks", o: "orgs", p: "people", s: "apps", a: "events", m: "meetings", e: "email", f: "forms" };

export function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/** Lists and the record page listen for these too; this hook only owns the global ones. */
export function useGlobalKeys(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    let chord = 0;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(!getState().palette);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || e.defaultPrevented) return;
      const { palette, help, view } = getState();
      if (palette || help || view !== "demo") return;
      if (e.key === "?") {
        e.preventDefault();
        setHelp(true);
        return;
      }
      if (chord && Date.now() - chord < 1200) {
        chord = 0;
        const page = JUMPS[e.key.toLowerCase()];
        if (page) {
          e.preventDefault();
          go({ page });
        }
        return;
      }
      if (e.key === "g" || e.key === "G") chord = Date.now();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}

export function ShortcutSheet() {
  const l = useL();
  const open = useStore((s) => s.help);
  const groups: [string, [string[], string][]][] = [
    [
      l("Overalt", "Everywhere"),
      [
        [["⌘", "K"], l("Søk og kommandoer", "Search and commands")],
        [["?"], l("Denne oversikten", "This overview")],
        [["Esc"], l("Lukk panel eller meny", "Close panel or menu")],
        [["⌘", "↵"], l("Lagre eller send", "Save or send")],
      ],
    ],
    [
      l("Gå til", "Go to"),
      [
        [["G", "I"], l("I dag", "Today")],
        [["G", "V"], l("Varsler", "Notifications")],
        [["G", "O"], l("Organisasjoner", "Organisations")],
        [["G", "S"], l("Søknader", "Applications")],
        [["G", "A"], l("Arrangementer", "Events")],
        [["G", "T"], l("Oppgaver", "Tasks")],
      ],
    ],
    [
      l("Lister", "Lists"),
      [
        [["J", "K"], l("Neste og forrige rad", "Next and previous row")],
        [["↵"], l("Forhåndsvis", "Preview")],
        [["O"], l("Åpne hele siden", "Open full page")],
        [["X"], l("Velg rad", "Select row")],
        [["/"], l("Søk i listen", "Search the list")],
      ],
    ],
    [
      l("På et kort", "On a record"),
      [
        [["N"], l("Nytt notat", "New note")],
        [["T"], l("Ny oppgave", "New task")],
        [["E"], l("Send e-post fra mal", "Send email from template")],
      ],
    ],
  ];
  return (
    <Dialog open={open} onClose={() => setHelp(false)} title={l("Hurtigtaster", "Keyboard shortcuts")} width={640}>
      <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {groups.map(([title, rows]) => (
          <section key={title}>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">{title}</h3>
            <ul className="flex flex-col gap-1.5">
              {rows.map(([keys, label]) => (
                <li key={label} className="flex items-center gap-3 text-[13px]">
                  <span className="min-w-0 flex-1">{label}</span>
                  <span className="flex gap-1">
                    {keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-5 text-xs text-muted-foreground">{l("Taster med én bokstav virker bare utenfor tekstfelt, og kan slås av under Innstillinger.", "Single-letter keys only work outside text fields and can be turned off in Settings.")}</p>
    </Dialog>
  );
}
