// «Send fra mal» (design-system §4.5): a non-modal panel beside the record — recipient chip, template, language, the
// merged text, and a send that waits 10 seconds for «Angre» (class D). Replies land in the advisor's Outlook.
import { motion } from "motion/react";
import { Info, Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { SidePanel } from "../../components/overlays";
import { Avatar, Button, Field, inputClass } from "../../components/ui";
import { useL } from "../../i18n/l";
import { fullName, personById, sendEmail } from "../../lib/actions";
import { openSheet, useStore } from "../../lib/store";

export function EmailPanel({ orgId, personId }: { orgId: string | null; personId?: string }) {
  const l = useL();
  const templates = useStore((s) => s.db.templates);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === orgId));
  const persons = useStore((s) => s.db.persons);
  const apps = useStore((s) => s.db.applications);
  const people = persons.filter((p) => p.orgId === orgId);
  const [tplId, setTplId] = useState("tpl2");
  const [to, setTo] = useState(personId ?? "");

  useEffect(() => {
    setTo(personId ?? people[0]?.id ?? "");
    setTplId("tpl2");
  }, [orgId, personId]);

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
    <SidePanel
      open={!!org}
      onClose={() => openSheet(null)}
      label={l("Send e-post fra mal", "Send email from template")}
      width={500}
      header={
        <div>
          <h2 className="text-base font-semibold">{l("Send e-post fra mal", "Send email from template")}</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{org?.name}</p>
        </div>
      }
      footer={
        <>
          <span className="flex-1 text-xs text-muted-foreground">{l("10 sekunder til å angre", "10 seconds to undo")}</span>
          <Button size="sm" variant="ghost" onClick={() => openSheet(null)}>
            {l("Avbryt", "Cancel")}
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Send size={14} />}
            kbd="⌘↵"
            disabled={!p}
            onClick={() => {
              if (!orgId) return;
              openSheet(null);
              sendEmail({ orgId, personId: p?.id, subject });
            }}
          >
            {l("Send", "Send")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={l("Til", "To")}>
          <div className="flex flex-wrap gap-1.5">
            {people.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={to === x.id}
                onClick={() => setTo(x.id)}
                className={`focus-ring inline-flex h-7 items-center gap-1.5 rounded-full border pr-2.5 pl-1 text-[13px] transition-colors ${to === x.id ? "border-ring/60 bg-selected text-selected-foreground" : "border-border hover:bg-accent"}`}
              >
                <Avatar name={fullName(x)} id={x.id} size={20} />
                {fullName(x)}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
          <Field label={l("Mal", "Template")}>
            <select value={tplId} onChange={(e) => setTplId(e.target.value)} className={inputClass}>
              {templates.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={l("Språk", "Language")}>
            <select className={inputClass} defaultValue="nb">
              <option value="nb">Norsk</option>
              <option value="en">English</option>
            </select>
          </Field>
        </div>
        <motion.div key={tplId + to} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-xl border border-border">
          <div className="border-b border-border bg-sunken px-4 py-2.5">
            <p className="text-xs text-muted-foreground">{l("Emne", "Subject")}</p>
            <p className="text-sm font-medium">{subject}</p>
          </div>
          <div className="px-4 py-3 text-[13.5px] leading-relaxed whitespace-pre-line">{body}</div>
        </motion.div>
        <p className="flex gap-2 text-xs text-muted-foreground">
          <Info size={14} className="mt-px shrink-0" />
          {l("Sendes fra felles adresse. Svar kommer i Outlook-innboksen din, og e-posten havner i tidslinjen med leveringsstatus.", "Sent from the shared address. Replies arrive in your Outlook inbox, and the email lands on the timeline with delivery status.")}
        </p>
      </div>
    </SidePanel>
  );
}
