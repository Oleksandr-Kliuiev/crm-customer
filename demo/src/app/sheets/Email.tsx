// Send from template (design-system §4.5): merge fields resolve live; sending starts a 10 s undo window.
import { motion } from "motion/react";
import { Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Sheet } from "../../components/overlays";
import { Button, Field, inputClass } from "../../components/ui";
import { fullName, personById, sendEmail } from "../../lib/actions";
import { openSheet, useStore } from "../../lib/store";

export function EmailSheet({ open, orgId, personId }: { open: boolean; orgId?: string; personId?: string }) {
  const templates = useStore((s) => s.db.templates);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === orgId));
  const persons = useStore((s) => s.db.persons);
  const apps = useStore((s) => s.db.applications);
  const people = persons.filter((p) => p.orgId === orgId);
  const [tplId, setTplId] = useState(templates[1]!.id);
  const [to, setTo] = useState(personId ?? "");

  useEffect(() => {
    if (open) {
      setTo(personId ?? people[0]?.id ?? "");
      setTplId(templates[1]!.id);
    }
  }, [open, personId]);

  const p = personById(to);
  const app = apps.find((a) => a.orgId === orgId);
  const tpl = templates.find((x) => x.id === tplId)!;
  const vars: Record<string, string> = {
    fornavn: p?.first ?? "",
    organisasjon: org?.name ?? "",
    saksnummer: app?.caseNo ?? "S-2026-0000",
    arrangement: "Frokostmøte: Grønn omstilling i havbruket",
    avsender: "Kari Nordvik",
  };
  const fill = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? `{{${k}}}`);
  const subject = useMemo(() => fill(tpl.subject), [tpl, to]);
  const body = useMemo(() => fill(tpl.body), [tpl, to]);

  return (
    <Sheet
      open={open}
      onClose={() => openSheet(null)}
      title="Send e-post fra mal"
      subtitle={org?.name}
      width={560}
      footer={
        <>
          <span className="mr-auto text-xs text-muted-foreground">Sendes via Brevo · 10 sekunder til å angre</span>
          <Button variant="ghost" onClick={() => openSheet(null)}>
            Avbryt
          </Button>
          <Button
            variant="primary"
            icon={<Send size={15} />}
            disabled={!p}
            onClick={() => {
              if (!orgId) return;
              openSheet(null);
              sendEmail({ orgId, personId: p?.id, subject });
            }}
          >
            Send
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Til">
            <select value={to} onChange={(e) => setTo(e.target.value)} className={inputClass}>
              {people.map((x) => (
                <option key={x.id} value={x.id}>
                  {fullName(x)} · {x.email}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Mal">
            <select value={tplId} onChange={(e) => setTplId(e.target.value)} className={inputClass}>
              {templates.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <motion.div key={tplId + to} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-xl border border-border">
          <div className="border-b border-border bg-secondary/50 px-4 py-2.5">
            <p className="text-xs text-muted-foreground">Emne</p>
            <p className="text-sm font-medium">{subject}</p>
          </div>
          <div className="px-4 py-3 text-sm leading-relaxed whitespace-pre-line">{body}</div>
          <div className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">Avmelding fra nyhetsbrev: lenke i bunnteksten · Sporing kun med samtykke</div>
        </motion.div>
        <p className="text-xs text-muted-foreground">
          Flettefelt: <code className="font-mono">{"{{fornavn}}"}</code>, <code className="font-mono">{"{{organisasjon}}"}</code>, <code className="font-mono">{"{{saksnummer}}"}</code>. Teksten i malene endres av
          rådgiverne selv; utseendet er felles.
        </p>
      </div>
    </Sheet>
  );
}
