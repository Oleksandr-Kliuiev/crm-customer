// Email: honest mailing statistics (clicks first, opens marked unreliable) and a segment send that only reaches
// people who consented, with a 30 s undo window.
import { motion } from "motion/react";
import { Info, Send, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Button, Card, Ticker } from "../../components/ui";
import { fmtDate, fmtPct } from "../../lib/format";
import { addActivity, patchDb, toast, useStore } from "../../lib/store";

type SegmentId = "aqua" | "growth" | "all";
const SEGMENTS: { id: SegmentId; label: string }[] = [
  { id: "aqua", label: "Havbruk og teknologi" },
  { id: "growth", label: "Alle i fase Vekst" },
  { id: "all", label: "Alle kontakter" },
];

export function Email() {
  const lang = useStore((s) => s.lang);
  const db = useStore((s) => s.db);
  const [segment, setSegment] = useState<SegmentId>("aqua");
  const sent = db.mailings.find((m) => m.id === "m1")!;

  const audience = useMemo(() => {
    const orgIds = new Set(
      db.orgs.filter((o) => (segment === "aqua" ? o.tags.includes("Havbruk") || o.tags.includes("Teknologi") : segment === "growth" ? o.phase === "Vekst" : true)).map((o) => o.id),
    );
    const people = db.persons.filter((p) => p.orgId && orgIds.has(p.orgId));
    return { total: people.length, consented: people.filter((p) => p.consentNews).length };
  }, [db, segment]);

  const bars: [string, number, string][] = [
    ["Levert", sent.delivered / sent.recipients, "bg-chart-2"],
    ["Klikket en lenke", sent.clicked / sent.delivered, "bg-chart-1"],
    ["Åpnet (usikre tall)", sent.opened / sent.delivered, "bg-chart-neutral"],
  ];

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">E-post og utsendelser</h1>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-1 flex items-center gap-2">
            <h2 className="flex-1 font-semibold">{sent.name}</h2>
            <Badge tone="success">Sendt {fmtDate(sent.sentAt!, lang)}</Badge>
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            {sent.recipients} mottakere · {sent.segment}
          </p>
          <ul className="flex flex-col gap-3">
            {bars.map(([label, v, color], i) => (
              <li key={label}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{label}</span>
                  <span className="font-medium tnum">{fmtPct(v, lang)}</span>
                </div>
                <span className="block h-2.5 overflow-hidden rounded-full bg-secondary">
                  <motion.span className={`block h-full rounded-full ${color}`} initial={{ width: 0 }} animate={{ width: `${v * 100}%` }} transition={{ type: "spring", stiffness: 80, damping: 18, delay: 0.1 + i * 0.08 }} />
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex gap-2 rounded-lg bg-secondary/60 p-3 text-xs text-muted-foreground">
            <Info size={14} className="mt-0.5 shrink-0" />
            Apple Mail og bildeblokkering gjør åpningsrater upålitelige, så klikk er hovedtallet. Åpninger og klikk spores bare for dem som har samtykket; {sent.unsubscribed} meldte seg av.
          </p>
        </Card>

        <Card className="p-5">
          <h2 className="mb-1 font-semibold">Invitasjon: Vekst på Vestlandet 2026</h2>
          <p className="mb-4 text-sm text-muted-foreground">Utkast · mal «Invitasjon til arrangement»</p>
          <label className="mb-3 flex flex-col gap-1.5 text-sm font-medium">
            Segment
            <select value={segment} onChange={(e) => setSegment(e.target.value as SegmentId)} className="h-9 rounded-lg border border-input bg-transparent px-2 text-sm font-normal">
              {SEGMENTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border p-3">
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Users size={12} /> I segmentet
              </p>
              <p className="text-2xl font-semibold">
                <Ticker value={audience.total} lang={lang} />
              </p>
            </div>
            <div className="rounded-lg border border-success/40 bg-success-subtle/60 p-3">
              <p className="text-xs text-success-subtle-foreground">Har samtykket</p>
              <p className="text-2xl font-semibold">
                <Ticker value={audience.consented} lang={lang} />
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Bare de {audience.consented} som har samtykket får e-posten. Avmeldte og sperrede adresser fjernes automatisk.</p>
          <Button
            className="mt-4"
            variant="primary"
            icon={<Send size={15} />}
            onClick={() =>
              toast(
                { title: `Sender til ${audience.consented} mottakere`, body: "Invitasjon: Vekst på Vestlandet 2026", undoMs: 30_000 },
                {
                  commit: () => {
                    patchDb((d) => ({ mailings: d.mailings.map((m) => (m.id === "m2" ? { ...m, sentAt: new Date(), recipients: audience.consented } : m)) }));
                    addActivity({ type: "email", at: new Date(), actorId: "s6", title: `Utsendelse: Invitasjon til Vekst på Vestlandet (${audience.consented} mottakere)`, meta: "Sendt via Brevo" });
                    toast({ title: "Utsendelsen er sendt", body: "Leveringsstatus kommer inn fortløpende", tone: "success" });
                  },
                },
              )
            }
          >
            Send til {audience.consented}
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">Du har 30 sekunder til å angre etter at du trykker Send.</p>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="mb-3 font-semibold">Maler</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {db.templates.map((t) => (
            <li key={t.id} className="rounded-lg border border-border p-3">
              <p className="text-sm font-medium">{t.name}</p>
              <p className="truncate text-xs text-muted-foreground">{t.subject}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Rådgiverne endrer teksten selv. Utseendet er felles og fungerer i Outlook, Gmail og på mobil.</p>
      </Card>
    </div>
  );
}
