// Forms: a field-list editor (not drag-and-drop page design), a live preview of the embedded form and a test
// submission that runs the whole automatic intake.
import { Reorder, motion } from "motion/react";
import { Copy, GripVertical, Play } from "lucide-react";
import { useState } from "react";
import { SubmissionFlow } from "../../components/SubmissionFlow";
import { Badge, Button, Card } from "../../components/ui";
import { peekCaseNo, receiveWebApplication } from "../../lib/actions";
import { toast, useStore } from "../../lib/store";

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

export function Forms() {
  const brreg = useStore((s) => s.db.brreg);
  const [fields, setFields] = useState(INITIAL);
  const [run, setRun] = useState(0);
  const [caseNo, setCaseNo] = useState(peekCaseNo);
  const entry = brreg[1]!;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <header className="flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <p className="text-sm text-muted-foreground">Skjema</p>
          <h1 className="text-2xl font-semibold tracking-tight">Søknad: Vekstprogrammet vår 2027</h1>
        </div>
        <Badge tone="success">Publisert · versjon 3</Badge>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="p-4">
          <h2 className="mb-1 font-semibold">Felter</h2>
          <p className="mb-3 text-xs text-muted-foreground">Dra for å endre rekkefølgen. Hvert felt kobles til et felt i CRM.</p>
          <Reorder.Group axis="y" values={fields} onReorder={setFields} className="flex flex-col gap-1.5">
            {fields.map((f) => (
              <Reorder.Item key={f.id} value={f} whileDrag={{ scale: 1.02, boxShadow: "var(--elevation-overlay)" }} className="flex cursor-grab items-center gap-2 rounded-lg border border-border bg-card px-2 py-2 active:cursor-grabbing">
                <GripVertical size={16} className="shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{f.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {f.type} → {f.maps}
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={f.required}
                  aria-label={`${f.label} påkrevd`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setFields(fields.map((x) => (x.id === f.id ? { ...x, required: !x.required } : x)))}
                  className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${f.required ? "bg-primary" : "bg-input/50"}`}
                >
                  <motion.span layout className={`absolute top-0.5 size-4 rounded-full bg-background shadow ${f.required ? "right-0.5" : "left-0.5"}`} transition={{ type: "spring", stiffness: 700, damping: 30 }} />
                </button>
              </Reorder.Item>
            ))}
          </Reorder.Group>
          <div className="mt-4 rounded-lg bg-secondary/60 p-3">
            <p className="mb-1.5 text-xs font-semibold">Bygg inn på nettsiden (Squarespace)</p>
            <code className="block overflow-x-auto font-mono text-[11px] whitespace-nowrap text-muted-foreground">{EMBED}</code>
            <Button
              size="sm"
              variant="ghost"
              className="mt-1.5"
              icon={<Copy size={13} />}
              onClick={() => {
                navigator.clipboard?.writeText(EMBED).catch(() => undefined);
                toast({ title: "Kode kopiert", body: "Lim inn i en Code-blokk på Squarespace", tone: "success" });
              }}
            >
              Kopier kode
            </Button>
          </div>
        </Card>

        <Card className="flex flex-col p-4">
          <h2 className="mb-1 font-semibold">Forhåndsvisning</h2>
          <p className="mb-3 text-xs text-muted-foreground">Slik ser søkeren skjemaet. Universell utforming: store felt, tydelige feil, fungerer med tastatur og skjermleser.</p>
          <motion.ol layout className="flex flex-col gap-3 rounded-xl border border-border p-4">
            {fields.map((f) => (
              <motion.li key={f.id} layout transition={{ type: "spring", stiffness: 420, damping: 34 }} className="flex flex-col gap-1">
                {f.type === "Samtykke" ? (
                  <span className="flex items-center gap-2 text-sm">
                    <span className="size-5 rounded border border-input" /> {f.label}
                  </span>
                ) : (
                  <>
                    <span className="text-sm font-medium">
                      {f.label}
                      {f.required && <span className="text-destructive"> *</span>}
                    </span>
                    <span className={`h-11 rounded-lg border border-input ${f.type === "Lang tekst" ? "h-20" : ""}`} />
                  </>
                )}
              </motion.li>
            ))}
            <li>
              <span className="inline-flex h-11 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground">Send søknad</span>
            </li>
          </motion.ol>
        </Card>
      </div>

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <h2 className="font-semibold">Test hele mottaket</h2>
            <p className="text-sm text-muted-foreground">En søknad fra nettsiden blir organisasjon, kontakt, kvittering og kort i «Mottatt» — uten manuelt arbeid.</p>
          </div>
          <Button
            variant="primary"
            icon={<Play size={15} />}
            onClick={() => {
              setCaseNo(peekCaseNo());
              setRun((n) => n + 1);
            }}
          >
            Send testinnsending
          </Button>
        </div>
        <SubmissionFlow
          run={run}
          applicant={{ orgnr: entry.orgnr, orgName: entry.name, person: entry.manager, email: "even@havglimtdata.no", project: "Værvarsling for fiskeflåten", caseNo, site: "deresnettside.no/sok" }}
          onDone={() => receiveWebApplication(entry, "Værvarsling for fiskeflåten", "Varsler fiskeflåten om lokalt vær og bølger med egne bøyer langs kysten. Søker støtte til 12 nye målebøyer.", caseNo)}
        />
      </Card>
    </div>
  );
}
