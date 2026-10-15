// Personal settings (design-system §4.11): appearance, language, density and shortcuts apply at once with «Lagret».
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { Card, SaveStatus, Segmented } from "../../components/ui";
import { useL } from "../../i18n/l";
import { applyTheme, setDensity, setLang, useStore } from "../../lib/store";
import { PageHeader } from "../chrome";

function Setting({ title, hint, children, saved }: { title: string; hint: string; children: React.ReactNode; saved: boolean }) {
  const l = useL();
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-[13px] text-muted-foreground">{hint}</p>
      </div>
      <div className="flex items-center gap-3">
        <AnimatePresence>{saved && <SaveStatus label={l("Lagret", "Saved")} />}</AnimatePresence>
        {children}
      </div>
    </div>
  );
}

export function Settings() {
  const l = useL();
  const theme = useStore((s) => s.theme);
  const lang = useStore((s) => s.lang);
  const density = useStore((s) => s.density);
  const [saved, setSaved] = useState("");
  const [single, setSingle] = useState(true);
  const mark = (k: string) => {
    setSaved(k);
    window.setTimeout(() => setSaved((s) => (s === k ? "" : s)), 2400);
  };
  return (
    <div className="mx-auto max-w-3xl pb-6">
      <PageHeader title={l("Innstillinger", "Settings")} />
      <div className="px-5 lg:px-8">
        <Card className="divide-y divide-border">
          <Setting title={l("Utseende", "Appearance")} hint={l("Følger systemet til du velger noe annet.", "Follows the system until you choose otherwise.")} saved={saved === "theme"}>
            <Segmented
              label={l("Utseende", "Appearance")}
              value={theme}
              onChange={(v) => (applyTheme(v), mark("theme"))}
              options={[
                { value: "system", label: l("System", "System") },
                { value: "light", label: l("Lyst", "Light") },
                { value: "dark", label: l("Mørkt", "Dark") },
              ]}
            />
          </Setting>
          <Setting title={l("Språk", "Language")} hint={l("Gjelder menyer og knapper. Data vises slik de er lagret.", "Applies to menus and buttons. Data shows as stored.")} saved={saved === "lang"}>
            <Segmented
              label={l("Språk", "Language")}
              value={lang}
              onChange={(v) => (setLang(v), mark("lang"))}
              options={[
                { value: "nb", label: "Norsk" },
                { value: "en", label: "English" },
              ]}
            />
          </Setting>
          <Setting title={l("Tetthet i tabeller", "Table density")} hint={l("Kompakt viser flere rader på små skjermer.", "Compact shows more rows on small screens.")} saved={saved === "density"}>
            <Segmented
              label={l("Tetthet", "Density")}
              value={density}
              onChange={(v) => (setDensity(v), mark("density"))}
              options={[
                { value: "comfortable", label: l("Standard", "Standard") },
                { value: "compact", label: l("Kompakt", "Compact") },
              ]}
            />
          </Setting>
          <Setting title={l("Hurtigtaster med én tast", "Single-key shortcuts")} hint={l("J, K, N, G … virker bare utenfor tekstfelt.", "J, K, N, G … only work outside text fields.")} saved={saved === "keys"}>
            <button
              type="button"
              role="switch"
              aria-checked={single}
              aria-label={l("Hurtigtaster med én tast", "Single-key shortcuts")}
              onClick={() => (setSingle((v) => !v), mark("keys"))}
              className={`focus-ring relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${single ? "border-primary bg-primary" : "border-input bg-input"}`}
            >
              <span className={`inline-block size-4 rounded-full bg-background shadow transition-transform ${single ? "translate-x-4" : "translate-x-0.5"}`} />
            </button>
          </Setting>
        </Card>
      </div>
    </div>
  );
}
