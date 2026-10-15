// Peek (design-system §4.3): the record's header, key facts, a quick note and the latest five events, next to the
// list. J/K in the list walks through records here; O opens the full page.
import { ArrowUpRight, BadgeCheck, CornerDownLeft } from "lucide-react";
import { useState } from "react";
import { SidePanel } from "../../../components/overlays";
import { TimelineItem } from "../../../components/Timeline";
import { Avatar, Button, Chip, DotLabel, Kbd } from "../../../components/ui";
import { TAG_HUES } from "../../../data/catalog";
import { useL } from "../../../i18n/l";
import { addNote, fullName } from "../../../lib/actions";
import { fmtNumber, fmtOrgnr } from "../../../lib/format";
import { go, openSheet, useStore } from "../../../lib/store";
import { PHASE_TONE } from "./Orgs";

export function OrgPeek({ id }: { id: string | null }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === id));
  const staff = useStore((s) => s.db.staff);
  const activities = useStore((s) => s.db.activities);
  const persons = useStore((s) => s.db.persons);
  const [note, setNote] = useState("");
  const owner = org ? staff.find((s) => s.id === org.ownerId) : undefined;
  const feed = org ? activities.filter((a) => a.orgId === org.id).slice(0, 5) : [];
  const people = org ? persons.filter((p) => p.orgId === org.id) : [];

  return (
    <SidePanel
      open={!!org}
      onClose={() => openSheet(null)}
      label={org?.name ?? ""}
      width={448}
      header={
        org && (
          <div className="flex items-start gap-3">
            <Avatar name={org.name} id={org.id} size={40} square />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-semibold">{org.name}</h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted-foreground">
                <span className="tabular-nums slashed-zero">{fmtOrgnr(org.orgnr)}</span> · {org.kommune}
                <BadgeCheck size={13} className="text-success" aria-label={l("Fra Enhetsregisteret", "From the Central Coordinating Register")} />
              </p>
            </div>
          </div>
        )
      }
      footer={
        org && (
          <>
            <span className="flex-1 text-xs text-muted-foreground">
              <Kbd>J</Kbd> <Kbd>K</Kbd> {l("neste og forrige", "next and previous")}
            </span>
            <Button size="sm" variant="primary" icon={<ArrowUpRight size={15} />} kbd="O" onClick={() => go({ page: "org", id: org.id })}>
              {l("Åpne", "Open")}
            </Button>
          </>
        )
      }
    >
      {org && (
        <div className="flex flex-col gap-5">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
            <div>
              <dt className="text-xs text-muted-foreground">{l("Rådgivingsfase", "Advisory phase")}</dt>
              <dd className="mt-0.5">
                <DotLabel label={org.phase} tone={PHASE_TONE[org.phase]} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{l("Eier", "Owner")}</dt>
              <dd className="mt-0.5 flex items-center gap-1.5">{owner && <Avatar name={owner.name} id={owner.id} size={18} />} {owner?.name}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{l("Ansatte", "Employees")}</dt>
              <dd className="mt-0.5 tnum">{org.employees}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{l("Omsetning 2025", "Revenue 2025")}</dt>
              <dd className="mt-0.5 tnum">{org.revenueMnok ? `${fmtNumber(org.revenueMnok, lang, 1)} MNOK` : "–"}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-muted-foreground">{l("Bransje", "Industry")}</dt>
              <dd className="mt-1 flex flex-wrap gap-1">
                {org.tags.map((t) => (
                  <Chip key={t} label={t} tone={TAG_HUES[t] ?? 1} />
                ))}
                <span className="text-xs text-muted-foreground">
                  NACE {org.nace.code} {org.nace.label}
                </span>
              </dd>
            </div>
          </dl>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!note.trim()) return;
              addNote(org.id, l("Notat", "Note"), note.trim());
              setNote("");
            }}
            className="rounded-lg border border-input bg-control-fill focus-within:border-ring"
          >
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && e.currentTarget.form?.requestSubmit()}
              rows={2}
              placeholder={l("Logg et notat …", "Log a note …")}
              aria-label={l("Logg notat", "Log note")}
              className="block w-full resize-none bg-transparent px-3 pt-2 text-[13px] outline-none placeholder:text-muted-foreground"
            />
            <div className="flex items-center justify-end gap-2 px-2 pb-2">
              <span className="text-xs text-muted-foreground">⌘↵</span>
              <Button size="xs" variant="primary" type="submit" icon={<CornerDownLeft size={13} />}>
                {l("Lagre", "Save")}
              </Button>
            </div>
          </form>

          <section>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">{l("Siste aktivitet", "Latest activity")}</h3>
            <ol>
              {feed.map((a, i) => (
                <TimelineItem key={a.id} a={a} last={i === feed.length - 1} compact />
              ))}
            </ol>
          </section>

          <section>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">{l("Personer", "People")}</h3>
            <ul className="flex flex-col gap-2">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 text-[13px]">
                  <Avatar name={fullName(p)} id={p.id} size={24} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{fullName(p)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {p.title} · {p.email}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </SidePanel>
  );
}
