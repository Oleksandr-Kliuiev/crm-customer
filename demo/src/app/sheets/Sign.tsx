// BankID signing from the organisation card: the provider's status changes animate as they arrive.
import { AnimatePresence, motion } from "motion/react";
import { Check, FileText, Loader, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "../../components/overlays";
import { Button } from "../../components/ui";
import { fullName, startSigning, type SignStep } from "../../lib/actions";
import { openSheet, useStore } from "../../lib/store";

const STEPS: { key: SignStep; label: string; detail: string }[] = [
  { key: "sent", label: "Sendt til signering", detail: "Lenke på e-post og SMS fra signeringsleverandøren" },
  { key: "opened", label: "Åpnet av mottaker", detail: "Dokumentet er lest" },
  { key: "signedFirst", label: "Signert av daglig leder", detail: "BankID · 1 av 2" },
  { key: "signed", label: "Signert av alle parter", detail: "BankID · 2 av 2 · PAdES-PDF" },
];
const ORDER: SignStep[] = ["draft", "sent", "opened", "signedFirst", "signed"];

export function SignSheet({ open, orgId }: { open: boolean; orgId?: string }) {
  const org = useStore((s) => s.db.orgs.find((o) => o.id === orgId));
  const contact = useStore((s) => s.db.persons.find((p) => p.orgId === orgId));
  const [step, setStep] = useState<SignStep>("draft");
  const cancel = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (open) setStep("draft");
    return () => cancel.current?.();
  }, [open]);

  const reached = (k: SignStep) => ORDER.indexOf(step) >= ORDER.indexOf(k);
  const current = ORDER[ORDER.indexOf(step) + 1];

  return (
    <Sheet
      open={open}
      onClose={() => openSheet(null)}
      title="Send til signering med BankID"
      subtitle={org?.name}
      footer={
        step === "draft" ? (
          <>
            <Button variant="ghost" onClick={() => openSheet(null)}>
              Avbryt
            </Button>
            <Button variant="primary" icon={<ShieldCheck size={15} />} onClick={() => orgId && (cancel.current = startSigning(orgId, setStep))} data-tour="sign-send">
              Send til signering
            </Button>
          </>
        ) : (
          <Button variant={step === "signed" ? "primary" : "ghost"} onClick={() => openSheet(null)}>
            {step === "signed" ? "Ferdig" : "Lukk – status oppdateres på kortet"}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3 rounded-xl border border-border p-3">
          <span className="inline-flex size-10 items-center justify-center rounded-lg bg-secondary">
            <FileText size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Samarbeidsavtale Vekstprogrammet vår 2027.pdf</p>
            <p className="text-xs text-muted-foreground">
              Signeres av {fullName(contact)} og Anne Vik · 4 sider
            </p>
          </div>
        </div>
        <ol className="relative flex flex-col gap-0">
          {STEPS.map((s, i) => {
            const done = reached(s.key);
            const active = current === s.key && step !== "draft";
            return (
              <li key={s.key} className="relative flex gap-3 pb-5 last:pb-0">
                {i < STEPS.length - 1 && (
                  <span className="absolute top-7 bottom-0 left-[13px] w-0.5 overflow-hidden rounded bg-border">
                    <motion.span className="block w-full bg-success" initial={false} animate={{ height: done ? "100%" : "0%" }} transition={{ duration: 0.5 }} />
                  </span>
                )}
                <motion.span
                  className={`relative z-10 inline-flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${done ? "border-success bg-success text-white" : active ? "border-info text-info" : "border-border text-muted-foreground"}`}
                  animate={done ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                  transition={{ duration: 0.35 }}
                >
                  <AnimatePresence mode="wait">
                    {done ? (
                      <motion.span key="ok" initial={{ scale: 0 }} animate={{ scale: 1 }}>
                        <Check size={14} strokeWidth={3} />
                      </motion.span>
                    ) : active ? (
                      <Loader key="spin" size={13} className="animate-spin" />
                    ) : (
                      <span key="n" className="text-xs font-semibold">
                        {i + 1}
                      </span>
                    )}
                  </AnimatePresence>
                </motion.span>
                <div className="pt-0.5">
                  <p className={`text-sm font-medium ${done || active ? "" : "text-muted-foreground"}`}>{s.label}</p>
                  <p className="text-xs text-muted-foreground">{s.detail}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <AnimatePresence>
          {step === "signed" && (
            <motion.div initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="rounded-xl border border-success/40 bg-success-subtle p-4 text-sm text-success-subtle-foreground">
              Signert PDF er arkivert på organisasjonskortet med kontrollsum (SHA-256) og kan ikke overskrives.
            </motion.div>
          )}
        </AnimatePresence>
        <p className="text-xs text-muted-foreground">Leverandør velges etter tilbud (for eksempel Posten Signering, Idura, Signicat eller Scrive). Demoen simulerer statusene.</p>
      </div>
    </Sheet>
  );
}
