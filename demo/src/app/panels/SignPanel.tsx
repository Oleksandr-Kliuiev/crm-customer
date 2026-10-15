// «Send til signering» (design-system §6.1, class C): first a summary with who signs what, then the provider's status
// changes as they arrive; the signed PDF lands on the record.
import { AnimatePresence, motion } from "motion/react";
import { Check, FileText, Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SidePanel } from "../../components/overlays";
import { Avatar, Button } from "../../components/ui";
import { useL } from "../../i18n/l";
import { fullName, startSigning, type SignStep } from "../../lib/actions";
import { openSheet, useStore } from "../../lib/store";

const ORDER: SignStep[] = ["draft", "sent", "opened", "signedFirst", "signed"];

export function SignPanel({ orgId }: { orgId: string | null }) {
  const l = useL();
  const org = useStore((s) => s.db.orgs.find((o) => o.id === orgId));
  const contact = useStore((s) => s.db.persons.find((p) => p.orgId === orgId));
  const [step, setStep] = useState<SignStep>("draft");
  const cancel = useRef<(() => void) | null>(null);

  useEffect(() => {
    setStep("draft");
    return () => cancel.current?.();
  }, [orgId]);

  const STEPS: { key: SignStep; label: string; detail: string }[] = [
    { key: "sent", label: l("Sendt til signering", "Sent for signing"), detail: l("Lenke på e-post og SMS fra signeringstjenesten", "Link by email and SMS from the signing service") },
    { key: "opened", label: l("Åpnet av mottaker", "Opened by recipient"), detail: l("Dokumentet er lest", "The document has been read") },
    { key: "signedFirst", label: l("Signert av daglig leder", "Signed by the managing director"), detail: "BankID · 1 / 2" },
    { key: "signed", label: l("Signert av alle parter", "Signed by all parties"), detail: "BankID · 2 / 2 · PAdES" },
  ];
  const reached = (k: SignStep) => ORDER.indexOf(step) >= ORDER.indexOf(k);
  const current = ORDER[ORDER.indexOf(step) + 1];

  return (
    <SidePanel
      open={!!org}
      onClose={() => openSheet(null)}
      label={l("Send til signering", "Send for signing")}
      width={460}
      header={
        <div>
          <h2 className="text-base font-semibold">{l("Send til signering med BankID", "Send for signing with BankID")}</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{org?.name}</p>
        </div>
      }
      footer={
        step === "draft" ? (
          <>
            <span className="flex-1" />
            <Button size="sm" variant="ghost" onClick={() => openSheet(null)}>
              {l("Avbryt", "Cancel")}
            </Button>
            <Button size="sm" variant="primary" icon={<ShieldCheck size={15} />} onClick={() => orgId && (cancel.current = startSigning(orgId, setStep))} data-tour="sign-send">
              {l("Send til 2 signatarer", "Send to 2 signatories")}
            </Button>
          </>
        ) : (
          <>
            <span className="flex-1 text-xs text-muted-foreground">{step === "signed" ? l("Ferdig signert", "Fully signed") : l("Status oppdateres på kortet", "Status updates on the record")}</span>
            <Button size="sm" variant={step === "signed" ? "primary" : "outline"} onClick={() => openSheet(null)}>
              {step === "signed" ? l("Ferdig", "Done") : l("Lukk", "Close")}
            </Button>
          </>
        )
      }
    >
      {org && (
        <div className="flex flex-col gap-5">
          <div className="flex items-center gap-3 rounded-xl border border-border p-3">
            <span className="inline-flex size-10 items-center justify-center rounded-lg bg-secondary">
              <FileText size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{l("Samarbeidsavtale Vekstprogrammet vår 2027.pdf", "Cooperation agreement Growth programme 2027.pdf")}</p>
              <p className="text-xs text-muted-foreground">{l("4 sider · fra malen «Samarbeidsavtale»", "4 pages · from the template «Cooperation agreement»")}</p>
            </div>
          </div>
          <section>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">{l("Signatarer", "Signatories")}</h3>
            <ul className="flex flex-col gap-2">
              {[
                [fullName(contact), contact?.title ?? l("Daglig leder", "Managing director"), contact?.id ?? "x"],
                ["Anne Vik", l("Daglig leder, oss", "Managing director, us"), "s2"],
              ].map(([name, role, id], i) => (
                <li key={id} className="flex items-center gap-2.5 text-[13px]">
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-secondary text-[11px] font-medium tnum">{i + 1}</span>
                  <Avatar name={name!} id={id} size={24} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{name}</span>
                    <span className="block text-xs text-muted-foreground">{role}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">BankID</span>
                </li>
              ))}
            </ul>
          </section>
          {step !== "draft" && (
            <ol className="flex flex-col">
              {STEPS.map((s, i) => {
                const done = reached(s.key);
                const active = current === s.key;
                return (
                  <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0">
                    {i < STEPS.length - 1 && (
                      <span className="absolute top-7 bottom-0 left-[13px] w-0.5 overflow-hidden rounded bg-border">
                        <motion.span className="block w-full bg-success" initial={false} animate={{ height: done ? "100%" : "0%" }} transition={{ duration: 0.45 }} />
                      </span>
                    )}
                    <motion.span
                      className={`relative z-10 inline-flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${done ? "border-success bg-success text-success-foreground" : active ? "border-info text-info" : "border-border text-muted-foreground"}`}
                      animate={done ? { scale: [1, 1.15, 1] } : { scale: 1 }}
                      transition={{ duration: 0.3 }}
                    >
                      {done ? <Check size={14} strokeWidth={3} /> : active ? <Loader2 size={13} className="animate-spin" /> : <span className="text-xs font-semibold">{i + 1}</span>}
                    </motion.span>
                    <div className="pt-0.5">
                      <p className={`text-sm font-medium ${done || active ? "" : "text-muted-foreground"}`}>{s.label}</p>
                      <p className="text-xs text-muted-foreground">{s.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          <AnimatePresence>
            {step === "signed" && (
              <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-success/40 bg-success-subtle p-3 text-[13px] text-success-subtle-foreground">
                {l("Signert PDF er arkivert på organisasjonskortet med kontrollsum (SHA-256) og kan ikke overskrives.", "The signed PDF is archived on the record with a checksum (SHA-256) and cannot be overwritten.")}
              </motion.p>
            )}
          </AnimatePresence>
          <p className="text-xs text-muted-foreground">{l("Leverandør velges etter tilbud (for eksempel Posten Signering, Idura, Signicat eller Scrive). Demoen simulerer statusene.", "The provider is chosen after quotes (for example Posten Signering, Idura, Signicat or Scrive). The demo simulates the statuses.")}</p>
        </div>
      )}
    </SidePanel>
  );
}
