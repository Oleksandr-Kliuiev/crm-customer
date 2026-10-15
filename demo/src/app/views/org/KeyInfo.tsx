// Right column of the record (design-system §4.4, 20rem): key information edited in place (§6.2: click, Enter saves,
// Esc cancels, «Lagret · Angre»), the registry source with «Oppdater», the people and the signed documents.
import { AnimatePresence } from "motion/react";
import { BadgeCheck, ChevronDown, FileCheck2, Loader2, Lock, MailCheck, MousePointerClick, Pencil } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Menu, MenuItem, Tooltip } from "../../../components/float";
import { Avatar, Card, CardHeader, DotLabel, SaveStatus } from "../../../components/ui";
import { ME } from "../../../data/seed";
import type { Org, Phase } from "../../../data/types";
import { useL } from "../../../i18n/l";
import { fullName } from "../../../lib/actions";
import { fmtDate, fmtNumber, NOW, at } from "../../../lib/format";
import { addActivity, toast, useStore } from "../../../lib/store";
import { updateOrg } from "../../../lib/work";
import { PHASE_TONE, PHASES } from "../orgs/Orgs";

function Row({ label, children, locked }: { label: string; children: ReactNode; locked?: boolean }) {
  return (
    <div className="grid min-h-8 grid-cols-[112px_minmax(0,1fr)] items-center gap-2 text-[13px]">
      <dt className="flex items-center gap-1 text-muted-foreground">
        {label}
        {locked && <Lock size={11} className="opacity-60" aria-label="Fra registeret" />}
      </dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function EditableNumber({ value, onSave, format, label }: { value: number; onSave: (v: number) => void; format: (v: number) => string; label: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) {
      setDraft(String(value));
      requestAnimationFrame(() => input.current?.select());
    }
  }, [editing, value]);
  const commit = () => {
    const n = Number(draft.replace(",", ".").replace(/\s/g, ""));
    setEditing(false);
    if (Number.isFinite(n) && n !== value) onSave(n);
  };
  return editing ? (
    <input
      ref={input}
      value={draft}
      inputMode="decimal"
      aria-label={label}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") {
          e.stopPropagation();
          setEditing(false);
        }
      }}
      className="-mx-2 h-7 w-[calc(100%+16px)] rounded-md border border-ring bg-background px-2 text-[13px] tabular-nums"
    />
  ) : (
    <button type="button" onClick={() => setEditing(true)} aria-label={`${label}: ${format(value)}. Endre`} className="focus-ring-inset group -mx-2 flex h-7 w-[calc(100%+16px)] items-center gap-2 rounded-md px-2 text-left hover:bg-accent">
      <span className="tnum">{format(value)}</span>
      <Pencil size={12} className="ml-auto text-muted-foreground opacity-0 group-hover:opacity-100" />
    </button>
  );
}

export function KeyInfo({ org }: { org: Org }) {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const staff = useStore((s) => s.db.staff);
  const persons = useStore((s) => s.db.persons);
  const activities = useStore((s) => s.db.activities);
  const [saved, setSaved] = useState<{ field: string; undo: () => void } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncedAt, setSyncedAt] = useState<Date>(() => at(-3, 2, 14));
  const owner = staff.find((s) => s.id === org.ownerId);
  const people = persons.filter((p) => p.orgId === org.id);
  const docs = activities.filter((a) => a.orgId === org.id && a.type === "signature");

  useEffect(() => {
    if (!saved) return;
    const id = window.setTimeout(() => setSaved(null), 10_000);
    return () => window.clearTimeout(id);
  }, [saved]);

  const save = (field: string, patch: Partial<Org>, log?: string) => {
    const undo = updateOrg(org.id, patch);
    if (log) addActivity({ type: "phase", at: new Date(), orgId: org.id, actorId: ME, title: log });
    setSaved({ field, undo });
  };
  const status = (field: string) => (
    <AnimatePresence>
      {saved?.field === field && (
        <span className="col-start-2 -mt-1 block">
          <SaveStatus onUndo={() => (saved.undo(), setSaved(null))} label={l("Lagret", "Saved")} undoLabel={l("Angre", "Undo")} />
        </span>
      )}
    </AnimatePresence>
  );

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title={l("Nøkkelinformasjon", "Key information")} />
        <dl className="flex flex-col gap-0.5 px-4 pb-3">
          <Row label={l("Rådgivingsfase", "Advisory phase")}>
            <Menu
              label={l("Rådgivingsfase", "Advisory phase")}
              width={200}
              trigger={(p) => (
                <button {...p} type="button" className="focus-ring-inset group -mx-2 flex h-7 w-[calc(100%+16px)] items-center gap-2 rounded-md px-2 text-left hover:bg-accent">
                  <DotLabel label={org.phase} tone={PHASE_TONE[org.phase]} />
                  <ChevronDown size={13} className="ml-auto text-muted-foreground opacity-0 group-hover:opacity-100" />
                </button>
              )}
            >
              {PHASES.map((ph: Phase) => (
                <MenuItem key={ph} checked={org.phase === ph} onSelect={() => ph !== org.phase && save("phase", { phase: ph }, l(`Rådgivingsfase endret til ${ph}`, `Advisory phase changed to ${ph}`))}>
                  <DotLabel label={ph} tone={PHASE_TONE[ph]} />
                </MenuItem>
              ))}
            </Menu>
          </Row>
          {status("phase")}
          <Row label={l("Eier", "Owner")}>
            <Menu
              label={l("Eier", "Owner")}
              width={220}
              trigger={(p) => (
                <button {...p} type="button" className="focus-ring-inset group -mx-2 flex h-7 w-[calc(100%+16px)] items-center gap-2 rounded-md px-2 text-left hover:bg-accent">
                  {owner && <Avatar name={owner.name} id={owner.id} size={18} />}
                  <span className="truncate">{owner?.name}</span>
                  <ChevronDown size={13} className="ml-auto text-muted-foreground opacity-0 group-hover:opacity-100" />
                </button>
              )}
            >
              {staff
                .filter((s) => s.role === "Rådgiver" || s.role === "Administrator")
                .map((s) => (
                  <MenuItem key={s.id} checked={org.ownerId === s.id} onSelect={() => s.id !== org.ownerId && save("owner", { ownerId: s.id })}>
                    {s.name}
                  </MenuItem>
                ))}
            </Menu>
          </Row>
          {status("owner")}
          <Row label={l("Ansatte", "Employees")}>
            <EditableNumber label={l("Ansatte", "Employees")} value={org.employees} format={(v) => fmtNumber(v, lang)} onSave={(v) => save("employees", { employees: Math.round(v) })} />
          </Row>
          {status("employees")}
          <Row label={l("Omsetning 2025", "Revenue 2025")}>
            <EditableNumber label={l("Omsetning", "Revenue")} value={org.revenueMnok} format={(v) => (v ? `${fmtNumber(v, lang, 1)} MNOK` : "–")} onSave={(v) => save("revenue", { revenueMnok: v })} />
          </Row>
          {status("revenue")}
          <Row label={l("Stiftet", "Founded")} locked>
            <span className="tnum">{org.founded}</span>
          </Row>
          <Row label={l("Næringskode", "Industry code")} locked>
            <span className="block truncate" title={org.nace.label}>
              <span className="tabular-nums">{org.nace.code}</span> {org.nace.label}
            </span>
          </Row>
          <Row label={l("Adresse", "Address")} locked>
            <span className="block truncate">
              {org.address}, {org.postnr}
            </span>
          </Row>
        </dl>
        <div className="flex items-center gap-2 border-t border-border px-4 py-2.5 text-xs text-muted-foreground" data-tour="org-brreg">
          <BadgeCheck size={14} className="shrink-0 text-success" />
          <span className="min-w-0 flex-1">
            {l("Fra Brønnøysundregistrene", "From the Brønnøysund registers")} · {l("oppdatert", "updated")} {syncedAt.getTime() > NOW.getTime() ? l("nå", "now") : fmtDate(syncedAt, lang)}
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={() => {
              setSyncing(true);
              window.setTimeout(() => {
                setSyncing(false);
                setSyncedAt(new Date(Date.now() + 1000));
                toast({ title: l("Oppdatert fra registeret", "Updated from the register"), body: l("Ingen endringer siden forrige natt", "No changes since last night"), tone: "success" });
              }, 900);
            }}
            className="focus-ring inline-flex items-center gap-1 rounded font-medium text-foreground hover:underline disabled:opacity-60"
          >
            {syncing && <Loader2 size={12} className="animate-spin" />}
            {l("Oppdater", "Refresh")}
          </button>
        </div>
      </Card>

      <Card>
        <CardHeader title={l("Personer", "People")} count={people.length} />
        <ul className="flex flex-col gap-2.5 px-4 pb-3">
          {people.map((p) => (
            <li key={p.id} className="flex items-center gap-2.5">
              <Avatar name={fullName(p)} id={p.id} size={28} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{fullName(p)}</p>
                <p className="truncate text-xs text-muted-foreground">{p.title}</p>
              </div>
              <span className="flex items-center gap-1">
                <Tooltip label={p.consentNews ? l("Samtykke til nyhetsbrev", "Newsletter consent") : l("Ikke samtykke til nyhetsbrev", "No newsletter consent")}>
                  <MailCheck size={14} className={p.consentNews ? "text-success" : "text-muted-foreground/40"} aria-label={p.consentNews ? l("Nyhetsbrev: ja", "Newsletter: yes") : l("Nyhetsbrev: nei", "Newsletter: no")} />
                </Tooltip>
                <Tooltip label={p.consentTracking ? l("Samtykke til sporing av klikk", "Click tracking consent") : l("Ikke samtykke til sporing", "No tracking consent")}>
                  <MousePointerClick size={14} className={p.consentTracking ? "text-success" : "text-muted-foreground/40"} aria-label={p.consentTracking ? l("Sporing: ja", "Tracking: yes") : l("Sporing: nei", "Tracking: no")} />
                </Tooltip>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      {docs.length > 0 && (
        <Card>
          <CardHeader title={l("Signerte dokumenter", "Signed documents")} count={docs.length} />
          <ul className="flex flex-col gap-2 px-4 pb-3">
            {docs.map((d) => (
              <li key={d.id} className="flex items-center gap-2.5 text-[13px]">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-success-subtle text-success-subtle-foreground">
                  <FileCheck2 size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{l("Samarbeidsavtale.pdf", "Cooperation agreement.pdf")}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    BankID · {fmtDate(d.at, lang)} · PAdES
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
