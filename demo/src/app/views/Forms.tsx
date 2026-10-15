// Skjema (design-system §4.7, §4.9): a field list where each field maps to the CRM, a live preview of the embedded
// form, the submissions the matcher was unsure about, and a test run of the whole automatic intake.
import { Reorder, motion } from "motion/react";
import { CheckCheck, Copy, GripVertical, Play } from "lucide-react";
import { useState } from "react";
import { SubmissionFlow } from "../../components/SubmissionFlow";
import { Avatar, Badge, Button, Card, CardHeader, Tabs } from "../../components/ui";
import { useL } from "../../i18n/l";
import { fullName, peekCaseNo, receiveWebApplication } from "../../lib/actions";
import { fmtWhen } from "../../lib/format";
import { toast, useStore } from "../../lib/store";
import { resolveSubmission } from "../../lib/work";
import { PageHeader } from "../chrome";

interface FormField {
  id: string;
  label: string;
  type: string;
  required: boolean;
  maps: string;
}

const INITIAL: FormField[] = [
  { id: "f1", label: "Organisasjonsnummer", type: "Brreg-oppslag", required: true, maps: "Organisasjon" },
  { id: "f2", label: "Kontaktperson", type: "Tekst", required: true, maps: "Person · navn" },
  { id: "f3", label: "E-post", type: "E-post", required: true, maps: "Person · e-post" },
  { id: "f4", label: "Prosjekttittel", type: "Tekst", required: true, maps: "Søknad · tittel" },
  { id: "f5", label: "Kort beskrivelse", type: "Lang tekst", required: true, maps: "Søknad · beskrivelse" },
  { id: "f6", label: "Søkt beløp (kr)", type: "Beløp", required: true, maps: "Søknad · beløp" },
  { id: "f7", label: "Vedlegg (PDF, maks 20 MB)", type: "Fil · virussjekk", required: false, maps: "Dokument" },
  { id: "f8", label: "Ja, send meg nyhetsbrev", type: "Samtykke", required: false, maps: "Samtykke · nyhetsbrev" },
];

const EMBED = `<iframe src="https://skjema.deresdomene.no/s/vekst-2027" title="Søknad: Vekstprogrammet" loading="lazy" style="width:100%;border:0"></iframe>`;

function Editor() {
  const l = useL();
  const brreg = useStore((s) => s.db.brreg);
  const [fields, setFields] = useState(INITIAL);
  const [run, setRun] = useState(0);
  const [caseNo, setCaseNo] = useState(peekCaseNo);
  const entry = brreg[1]!;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={l("Felter", "Fields")} count={fields.length}>
            <span className="text-xs text-muted-foreground">{l("Dra for å endre rekkefølgen", "Drag to reorder")}</span>
          </CardHeader>
          <Reorder.Group axis="y" values={fields} onReorder={setFields} className="flex flex-col gap-1.5 px-3 pb-3">
            {fields.map((f) => (
              <Reorder.Item key={f.id} value={f} whileDrag={{ scale: 1.02, boxShadow: "var(--elevation-overlay)" }} className="flex cursor-grab items-center gap-2 rounded-lg border border-border bg-card px-2 py-2 active:cursor-grabbing">
                <GripVertical size={15} className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{f.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {f.type} → {f.maps}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">{f.required ? l("Må fylles ut", "Required") : l("Valgfritt", "Optional")}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={f.required}
                  aria-label={l(`${f.label} må fylles ut`, `${f.label} required`)}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setFields(fields.map((x) => (x.id === f.id ? { ...x, required: !x.required } : x)))}
                  className={`focus-ring relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${f.required ? "border-primary bg-primary" : "border-input bg-input"}`}
                >
                  <span className={`inline-block size-4 rounded-full bg-background shadow transition-transform ${f.required ? "translate-x-4" : "translate-x-0.5"}`} />
                </button>
              </Reorder.Item>
            ))}
          </Reorder.Group>
          <div className="mx-3 mb-3 rounded-lg bg-secondary/70 p-3">
            <p className="mb-1.5 text-xs font-medium">{l("Bygg inn på nettsiden (Squarespace)", "Embed on the website (Squarespace)")}</p>
            <code className="block overflow-x-auto font-mono text-[11px] whitespace-nowrap text-muted-foreground">{EMBED}</code>
            <Button
              size="xs"
              variant="ghost"
              className="mt-1.5"
              icon={<Copy size={13} />}
              onClick={() => {
                navigator.clipboard?.writeText(EMBED).catch(() => undefined);
                toast({ title: l("Koden er kopiert", "Code copied"), body: l("Lim inn i en Code-blokk på Squarespace", "Paste into a Code block in Squarespace"), tone: "success" });
              }}
            >
              {l("Kopier kode", "Copy code")}
            </Button>
          </div>
        </Card>
        <Card className="flex flex-col">
          <CardHeader title={l("Forhåndsvisning", "Preview")}>
            <span className="text-xs text-muted-foreground">{l("Slik ser søkeren det", "What the applicant sees")}</span>
          </CardHeader>
          <motion.ol layout className="mx-4 mb-4 flex flex-col gap-3 rounded-xl border border-border bg-background p-4">
            <li className="text-xs text-muted-foreground">{l("Felt merket (valgfritt) kan stå tomme.", "Fields marked (optional) may be left empty.")}</li>
            {fields.map((f) => (
              <motion.li key={f.id} layout transition={{ type: "spring", stiffness: 420, damping: 34 }} className="flex flex-col gap-1">
                {f.type === "Samtykke" ? (
                  <span className="flex items-center gap-2 text-sm">
                    <span className="size-5 rounded border border-input" /> {f.label}
                  </span>
                ) : (
                  <>
                    <span className="text-sm font-medium">
                      {f.label} {!f.required && <span className="font-normal text-muted-foreground">({l("valgfritt", "optional")})</span>}
                    </span>
                    <span className={`rounded-lg border border-input ${f.type === "Lang tekst" ? "h-20" : "h-11"}`} />
                  </>
                )}
              </motion.li>
            ))}
            <li>
              <span className="inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground">{l("Send inn søknad", "Submit application")}</span>
            </li>
          </motion.ol>
        </Card>
      </div>
      <Card>
        <CardHeader title={l("Test hele mottaket", "Test the whole intake")}>
          <Button size="sm" variant="primary" icon={<Play size={14} />} onClick={() => (setCaseNo(peekCaseNo()), setRun((n) => n + 1))}>
            {l("Send testinnsending", "Send test submission")}
          </Button>
        </CardHeader>
        <p className="px-4 pb-3 text-[13px] text-muted-foreground">{l("En søknad fra nettsiden blir organisasjon, kontakt, kvittering og kort i «Mottatt» uten manuelt arbeid.", "An application from the website becomes an organisation, a contact, a receipt and a card in «Received» without manual work.")}</p>
        <div className="px-4 pb-4">
          <SubmissionFlow
            run={run}
            applicant={{ orgnr: entry.orgnr, orgName: entry.name, person: entry.manager, email: "even@havglimtdata.no", project: "Værvarsling for fiskeflåten", caseNo, site: "deresnettside.no/sok" }}
            onDone={() => receiveWebApplication(entry, "Værvarsling for fiskeflåten", "Varsler fiskeflåten om lokalt vær og bølger med egne bøyer langs kysten. Søker støtte til 12 nye målebøyer.", caseNo)}
          />
        </div>
      </Card>
    </div>
  );
}

function Submissions() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const subs = useStore((s) => s.db.submissions);
  const persons = useStore((s) => s.db.persons);
  const label = (st: string) => ({ pending: l("Til vurdering", "To review"), linked: l("Koblet", "Linked"), created: l("Ny person", "New person"), ignored: l("Ignorert", "Ignored") })[st];
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <ul className="divide-y divide-border">
        {subs.map((s) => {
          const p = persons.find((x) => x.id === s.candidateId);
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar name={s.name} id={s.email} size={28} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {s.name} <span className="font-normal text-muted-foreground">· {s.email}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {s.form} · {fmtWhen(s.at, lang)} · {l("ligner på", "resembles")} {fullName(p)} ({s.reason.toLowerCase()})
                </p>
              </div>
              {s.status === "pending" ? (
                <span className="flex gap-1.5">
                  <Button size="xs" variant="primary" onClick={() => resolveSubmission(s.id, "linked")}>
                    {l("Koble", "Link")}
                  </Button>
                  <Button size="xs" onClick={() => resolveSubmission(s.id, "created")}>
                    {l("Opprett ny", "Create new")}
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => resolveSubmission(s.id, "ignored")}>
                    {l("Ignorer", "Ignore")}
                  </Button>
                </span>
              ) : (
                <Badge tone={s.status === "ignored" ? "neutral" : "success"}>
                  <CheckCheck size={12} /> {label(s.status)}
                </Badge>
              )}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">{l("Sikre treff (samme e-post) kobles automatisk. Her havner bare det systemet er usikkert på.", "Certain matches (same email) are linked automatically. Only the uncertain ones end up here.")}</p>
    </div>
  );
}

export function Forms() {
  const l = useL();
  const pending = useStore((s) => s.db.submissions.filter((x) => x.status === "pending").length);
  const [tab, setTab] = useState<"fields" | "submissions">(pending ? "submissions" : "fields");
  return (
    <div className="mx-auto max-w-[1180px] pb-6">
      <PageHeader crumbs={[{ label: l("Skjema", "Forms") }]} title={l("Søknad: Vekstprogrammet vår 2027", "Application: Growth programme spring 2027")} meta={<Badge tone="success">{l("Publisert · versjon 3", "Published · version 3")}</Badge>} />
      <div className="flex flex-col gap-4 px-5 lg:px-8">
        <Tabs
          id="form-tabs"
          value={tab}
          onChange={setTab}
          items={[
            { value: "submissions", label: l("Til vurdering", "To review"), count: pending },
            { value: "fields", label: l("Felter og forhåndsvisning", "Fields and preview") },
          ]}
        />
        {tab === "fields" ? <Editor /> : <Submissions />}
      </div>
    </div>
  );
}
