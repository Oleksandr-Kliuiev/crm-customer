// People: who they are, where they work and what they consented to (consent decides who gets campaigns).
import { MailCheck, MousePointerClick, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Tooltip } from "../../components/float";
import { Avatar } from "../../components/ui";
import { useL } from "../../i18n/l";
import { fullName } from "../../lib/actions";
import { go, useStore } from "../../lib/store";
import { PageHeader } from "../chrome";

const collator = new Intl.Collator("nb");

export function People() {
  const l = useL();
  const persons = useStore((s) => s.db.persons);
  const orgs = useStore((s) => s.db.orgs);
  const density = useStore((s) => s.density);
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return persons.filter((p) => !term || `${p.first} ${p.last} ${p.email}`.toLowerCase().includes(term)).sort((a, b) => collator.compare(a.last, b.last));
  }, [persons, q]);
  const consented = persons.filter((p) => p.consentNews).length;
  return (
    <div className="flex min-h-full flex-col">
      <PageHeader
        title={l("Personer", "People")}
        meta={<span className="text-sm text-muted-foreground tnum">{persons.length}</span>}
        actions={
          <span className="text-xs text-muted-foreground">
            {consented} {l("med samtykke til nyhetsbrev", "with newsletter consent")}
          </span>
        }
      />
      <div className="sticky top-0 z-20 border-y border-border bg-background/95 px-5 py-2 backdrop-blur lg:px-8">
        <div className="relative w-full sm:w-72">
          <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={l("Navn eller e-post", "Name or email")} aria-label={l("Søk i personer", "Search people")} className="h-8 w-full rounded-md border border-input bg-control-fill pl-8 text-[13px] placeholder:text-muted-foreground focus-visible:border-ring" />
        </div>
      </div>
      <div className="overflow-x-auto px-2 lg:px-4">
        <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="h-9 px-3 font-medium">
                {l("Navn", "Name")}
              </th>
              <th scope="col" className="h-9 px-3 font-medium">
                {l("Organisasjon", "Organisation")}
              </th>
              <th scope="col" className="h-9 px-3 font-medium">
                {l("E-post", "Email")}
              </th>
              <th scope="col" className="h-9 w-28 px-3 font-medium">
                {l("Samtykke", "Consent")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const org = orgs.find((o) => o.id === p.orgId);
              return (
                <tr key={p.id} onClick={() => org && go({ page: "org", id: org.id })} className={`cursor-default hover:bg-accent/50 [&>td]:border-b [&>td]:border-border [&>td]:px-3 ${density === "compact" ? "[&>td]:h-8" : "[&>td]:h-10"}`}>
                  <td>
                    <span className="flex items-center gap-2.5">
                      <Avatar name={fullName(p)} id={p.id} size={22} />
                      <span className="min-w-0">
                        <span className="font-medium">{fullName(p)}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{p.title}</span>
                      </span>
                    </span>
                  </td>
                  <td className="text-[13px]">{org?.name ?? "–"}</td>
                  <td className="text-[13px] text-muted-foreground">{p.email}</td>
                  <td>
                    <span className="flex items-center gap-2">
                      <Tooltip label={p.consentNews ? l("Nyhetsbrev: ja", "Newsletter: yes") : l("Nyhetsbrev: nei", "Newsletter: no")}>
                        <MailCheck size={15} className={p.consentNews ? "text-success" : "text-muted-foreground/35"} />
                      </Tooltip>
                      <Tooltip label={p.consentTracking ? l("Sporing: ja", "Tracking: yes") : l("Sporing: nei", "Tracking: no")}>
                        <MousePointerClick size={15} className={p.consentTracking ? "text-success" : "text-muted-foreground/35"} />
                      </Tooltip>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="px-3 py-3 text-xs text-muted-foreground">{l("Samtykker registreres i skjemaene. Innsyn, eksport og sletting gjøres fra personens kort.", "Consents are recorded by the forms. Access, export and deletion happen from the person's record.")}</p>
      </div>
    </div>
  );
}
