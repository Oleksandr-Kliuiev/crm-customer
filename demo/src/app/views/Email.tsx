// E-post (design-system §4.5, §6.1): campaigns with honest numbers (clicks first, opens marked unreliable), templates
// the advisors edit themselves, and a composer whose audience is counted live and checked for consent before sending.
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Info, Monitor, Plus, Send, Smartphone, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { Dialog } from "../../components/overlays";
import { Badge, Button, Card, Segmented, Tabs, Ticker } from "../../components/ui";
import { useL } from "../../i18n/l";
import { fmtDate, fmtNumber, fmtPct } from "../../lib/format";
import { addActivity, go, patchDb, toast, useStore } from "../../lib/store";
import { PageHeader } from "../chrome";

type SegmentId = "aqua" | "growth" | "breakfast" | "all";

function useAudience(segment: SegmentId) {
  const db = useStore((s) => s.db);
  return useMemo(() => {
    const e1 = db.events.find((e) => e.id === "e1");
    const people =
      segment === "breakfast"
        ? db.persons.filter((p) => e1?.registrations.some((r) => r.personId === p.id && r.status !== "waitlist"))
        : db.persons.filter((p) => {
            const o = db.orgs.find((x) => x.id === p.orgId);
            if (!o) return false;
            return segment === "aqua" ? o.tags.includes("Havbruk") || o.tags.includes("Teknologi") : segment === "growth" ? o.phase === "Vekst" : true;
          });
    const noConsent = people.filter((p) => !p.consentNews).length;
    const bounced = Math.min(2, people.length - noConsent);
    return { total: people.length, noConsent, bounced, send: people.length - noConsent - bounced, sample: people.find((p) => p.consentNews) };
  }, [db, segment]);
}

function Composer() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const templates = useStore((s) => s.db.templates);
  const [segment, setSegment] = useState<SegmentId>("aqua");
  const [tpl, setTpl] = useState("tpl3");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [preflight, setPreflight] = useState(false);
  const a = useAudience(segment);
  const template = templates.find((t) => t.id === tpl)!;
  const merge = (s: string) =>
    s
      .replace(/\{\{fornavn\}\}/g, a.sample?.first ?? "Ingrid")
      .replace(/\{\{arrangement\}\}/g, "Vekst på Vestlandet 2026")
      .replace(/\{\{organisasjon\}\}/g, "Havbris Analyse AS")
      .replace(/\{\{saksnummer\}\}/g, "S-2026-0106")
      .replace(/\{\{avsender\}\}/g, "Sigrid Aas");
  const SEGMENTS: [SegmentId, string][] = [
    ["aqua", l("Havbruk og teknologi", "Aquaculture and technology")],
    ["growth", l("Alle i fase Vekst", "Everyone in phase Growth")],
    ["breakfast", l("Påmeldte på frokostmøtet", "Breakfast meeting participants")],
    ["all", l("Alle kontakter", "All contacts")],
  ];
  const send = () => {
    setPreflight(false);
    toast(
      { title: l(`Sendes til ${a.send} mottakere`, `Sending to ${a.send} recipients`), body: merge(template.subject), undoMs: 30_000 },
      {
        commit: () => {
          patchDb((d) => ({ mailings: d.mailings.map((m) => (m.id === "m2" ? { ...m, sentAt: new Date(), recipients: a.send, delivered: a.send - 1, clicked: Math.round(a.send * 0.16), opened: Math.round(a.send * 0.48) } : m)) }));
          addActivity({ type: "email", at: new Date(), actorId: "s6", title: l(`Utsendelse: Invitasjon til Vekst på Vestlandet (${a.send} mottakere)`, `Campaign: Invitation (${a.send} recipients)`), meta: "Sendt via Brevo" });
          toast({ title: l("Utsendelsen er sendt", "The campaign is sent"), body: l("Leveringsstatus kommer inn fortløpende", "Delivery status arrives continuously"), tone: "success" });
          go({ page: "email" });
        },
      },
    );
  };
  return (
    <div className="grid gap-5 px-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:px-8">
      <div className="flex flex-col gap-4">
        <Card className="p-4">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium">
            {l("Mal", "Template")}
            <select value={tpl} onChange={(e) => setTpl(e.target.value)} className="h-9 rounded-md border border-input bg-control-fill px-2 text-sm font-normal">
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="mt-4">
            <legend className="mb-1.5 text-[13px] font-medium">{l("Mottakere", "Recipients")}</legend>
            <div className="flex flex-col gap-1">
              {SEGMENTS.map(([id, label]) => (
                <label key={id} className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-[13px] transition-colors ${segment === id ? "border-ring/60 bg-selected" : "border-border hover:bg-accent/50"}`}>
                  <input type="radio" name="segment" checked={segment === id} onChange={() => setSegment(id)} className="size-4 accent-[var(--primary)]" />
                  <span className="flex-1">{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </Card>
        <Card className="p-4">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users size={13} /> {l("Får e-posten", "Will receive it")}
          </p>
          <p className="mt-0.5 text-3xl font-semibold">
            <Ticker value={a.send} lang={lang} />
          </p>
          <ul className="mt-3 flex flex-col gap-1 text-[13px]">
            <li className="flex justify-between">
              <span className="text-muted-foreground">{l("I segmentet", "In the segment")}</span>
              <span className="tnum">{a.total}</span>
            </li>
            <li className="flex justify-between">
              <span className="text-muted-foreground">{l("Mangler samtykke", "No consent")}</span>
              <span className="tnum">−{a.noConsent}</span>
            </li>
            <li className="flex justify-between">
              <span className="text-muted-foreground">{l("Returnert tidligere", "Bounced before")}</span>
              <span className="tnum">−{a.bounced}</span>
            </li>
          </ul>
          <Button className="mt-4 w-full" variant="primary" icon={<Send size={15} />} onClick={() => setPreflight(true)}>
            {l(`Send til ${a.send} mottakere …`, `Send to ${a.send} recipients …`)}
          </Button>
        </Card>
      </div>
      <Card className="flex min-h-[460px] flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2">
          <p className="flex-1 truncate text-xs text-muted-foreground">
            {l("Forhåndsvis som", "Preview as")} <span className="font-medium text-foreground">{a.sample ? `${a.sample.first} ${a.sample.last}` : "–"}</span>
          </p>
          <Segmented
            label={l("Enhet", "Device")}
            value={device}
            onChange={setDevice}
            options={[
              { value: "desktop", label: l("PC", "Desktop") },
              { value: "mobile", label: l("Mobil", "Mobile") },
            ]}
          />
        </div>
        <div className="flex flex-1 justify-center bg-sunken p-5">
          <motion.div layout transition={{ type: "spring", stiffness: 300, damping: 34 }} className="flex w-full flex-col overflow-hidden rounded-lg border border-border bg-white text-[#0a0a0a] shadow-raised" style={{ maxWidth: device === "desktop" ? 600 : 340 }}>
            <div className="border-b border-[#e5e5e5] px-5 py-3 text-[13px]">
              <p className="text-[#696969]">{l("Fra", "From")}: {l("Deres organisasjon", "Your organisation")} &lt;post@deresdomene.no&gt;</p>
              <p className="mt-0.5 font-semibold">{merge(template.subject)}</p>
            </div>
            <div className="px-5 py-5 text-[14px] leading-relaxed whitespace-pre-line">{merge(template.body)}</div>
            <div className="px-5 pb-5">
              <span className="inline-block rounded-md bg-[#171717] px-4 py-2 text-[13px] font-medium text-white">{l("Meld deg på", "Register")}</span>
            </div>
            <p className="mt-auto border-t border-[#e5e5e5] px-5 py-3 text-[11px] text-[#696969]">{l("Du får denne e-posten fordi du har samtykket til nyhetsbrev. Meld deg av.", "You receive this because you consented to newsletters. Unsubscribe.")}</p>
          </motion.div>
        </div>
      </Card>
      <Dialog
        open={preflight}
        onClose={() => setPreflight(false)}
        title={l(`Sende til ${a.send} mottakere?`, `Send to ${a.send} recipients?`)}
        footer={
          <>
            <Button size="sm" variant="ghost" onClick={() => setPreflight(false)}>
              {l("Avbryt", "Cancel")}
            </Button>
            <Button size="sm" onClick={() => toast({ title: l("Test sendt til deg", "Test sent to you"), body: "kari.nordvik@deresdomene.no", tone: "success" })}>
              {l("Send test til meg", "Send test to me")}
            </Button>
            <Button size="sm" variant="primary" icon={<Send size={14} />} onClick={send}>
              {l(`Send til ${a.send} mottakere`, `Send to ${a.send} recipients`)}
            </Button>
          </>
        }
      >
        <p className="text-sm">
          «{merge(template.subject)}» · {SEGMENTS.find(([id]) => id === segment)?.[1]}
        </p>
        <p className="mt-2 text-[13px] text-muted-foreground">
          {l(`${a.noConsent + a.bounced} er utelatt: ${a.noConsent} mangler samtykke, ${a.bounced} har returnert tidligere.`, `${a.noConsent + a.bounced} are left out: ${a.noConsent} lack consent, ${a.bounced} bounced before.`)} {l("Du har 30 sekunder til å angre etter at du trykker Send.", "You have 30 seconds to undo after pressing Send.")}
        </p>
      </Dialog>
    </div>
  );
}

export function Email() {
  const l = useL();
  const lang = useStore((s) => s.lang);
  const route = useStore((s) => s.route);
  const mailings = useStore((s) => s.db.mailings);
  const templates = useStore((s) => s.db.templates);
  const [tab, setTab] = useState<"campaigns" | "templates">("campaigns");
  const composing = route.tab === "compose";
  const sent = mailings.find((m) => m.id === "m1")!;

  if (composing)
    return (
      <div className="mx-auto max-w-[1180px] pb-6">
        <PageHeader
          crumbs={[{ label: l("E-post", "Email"), to: { page: "email" } }, { label: l("Ny utsendelse", "New campaign") }]}
          title={l("Invitasjon: Vekst på Vestlandet 2026", "Invitation: Growth in Western Norway 2026")}
          meta={<Badge>{l("Utkast · lagret", "Draft · saved")}</Badge>}
          actions={
            <Button size="sm" variant="ghost" icon={<ArrowLeft size={15} />} onClick={() => go({ page: "email" })}>
              {l("Tilbake", "Back")}
            </Button>
          }
        />
        <Composer />
      </div>
    );

  return (
    <div className="mx-auto max-w-[1180px] pb-6">
      <PageHeader
        title={l("E-post", "Email")}
        actions={
          <Button size="sm" variant="primary" icon={<Plus size={15} />} onClick={() => go({ page: "email", tab: "compose" })}>
            {l("Ny utsendelse", "New campaign")}
          </Button>
        }
      />
      <div className="flex flex-col gap-4 px-5 lg:px-8">
        <Tabs
          id="email-tabs"
          value={tab}
          onChange={setTab}
          items={[
            { value: "campaigns", label: l("Utsendelser", "Campaigns"), count: mailings.length },
            { value: "templates", label: l("Maler", "Templates"), count: templates.length },
          ]}
        />
        <AnimatePresence mode="wait" initial={false}>
          {tab === "campaigns" ? (
            <motion.div key="c" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="flex flex-col gap-4">
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <table className="w-full border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th scope="col" className="h-9 px-4 font-medium">
                        {l("Navn", "Name")}
                      </th>
                      <th scope="col" className="h-9 px-3 font-medium">
                        Status
                      </th>
                      <th scope="col" className="h-9 px-3 text-right font-medium">
                        {l("Mottakere", "Recipients")}
                      </th>
                      <th scope="col" className="h-9 px-3 text-right font-medium">
                        {l("Klikk", "Clicks")}
                      </th>
                      <th scope="col" className="h-9 px-4 text-right font-medium">
                        {l("Åpninger (usikre)", "Opens (unreliable)")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {mailings.map((m) => (
                      <tr key={m.id} onClick={() => !m.sentAt && go({ page: "email", tab: "compose" })} className={`[&>td]:h-12 [&>td]:border-t [&>td]:border-border ${m.sentAt ? "" : "cursor-pointer hover:bg-accent/40"}`}>
                        <td className="px-4">
                          <span className="block font-medium">{m.name}</span>
                          <span className="block text-xs text-muted-foreground">{m.segment}</span>
                        </td>
                        <td className="px-3">{m.sentAt ? <Badge tone="success">{l("Sendt", "Sent")} {fmtDate(m.sentAt, lang)}</Badge> : <Badge>{l("Utkast", "Draft")}</Badge>}</td>
                        <td className="px-3 text-right tnum">{m.recipients ? fmtNumber(m.recipients, lang) : "–"}</td>
                        <td className="px-3 text-right font-medium tnum">{m.delivered ? fmtPct(m.clicked / m.delivered, lang) : "–"}</td>
                        <td className="px-4 text-right text-muted-foreground tnum">{m.delivered ? fmtPct(m.opened / m.delivered, lang) : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Card className="p-5">
                <p className="mb-3 text-[13px] font-semibold">
                  {sent.name} · {sent.recipients} {l("mottakere", "recipients")}
                </p>
                <ul className="grid gap-4 sm:grid-cols-3">
                  {[
                    [l("Levert", "Delivered"), sent.delivered / sent.recipients, "bg-chart-2"],
                    [l("Klikket en lenke", "Clicked a link"), sent.clicked / sent.delivered, "bg-chart-1"],
                    [l("Åpnet (usikre tall)", "Opened (unreliable)"), sent.opened / sent.delivered, "bg-chart-neutral"],
                  ].map(([label, v, color], i) => (
                    <li key={String(label)}>
                      <p className="flex justify-between text-[13px]">
                        <span>{label}</span>
                        <span className="font-medium tnum">{fmtPct(v as number, lang)}</span>
                      </p>
                      <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-secondary">
                        <motion.span className={`block h-full rounded-full ${color}`} initial={{ width: 0 }} animate={{ width: `${(v as number) * 100}%` }} transition={{ type: "spring", stiffness: 90, damping: 20, delay: 0.1 + i * 0.08 }} />
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 flex gap-2 text-xs text-muted-foreground">
                  <Info size={14} className="mt-px shrink-0" />
                  {l(`Apple Mail og bildeblokkering gjør åpningsrater upålitelige, så klikk er hovedtallet. Sporing skjer bare for dem som har samtykket; ${sent.unsubscribed} meldte seg av.`, `Apple Mail and image blocking make open rates unreliable, so clicks are the main number. Tracking only applies to those who consented; ${sent.unsubscribed} unsubscribed.`)}
                </p>
              </Card>
            </motion.div>
          ) : (
            <motion.ul key="t" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="grid gap-3 sm:grid-cols-2">
              {templates.map((t) => (
                <li key={t.id} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-raised">
                  <div className="flex items-center gap-2">
                    <p className="flex-1 text-sm font-medium">{t.name}</p>
                    <span className="flex gap-1">
                      <Badge>nb</Badge>
                      <Badge>en</Badge>
                    </span>
                  </div>
                  <p className="truncate text-[13px]">{t.subject}</p>
                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{t.body.replace(/\n+/g, " ")}</p>
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Monitor size={13} />
          <Smartphone size={13} />
          {l("Rådgiverne endrer teksten selv. Utseendet er felles og fungerer i Outlook, Gmail og på mobil.", "Advisors edit the text themselves. The layout is shared and works in Outlook, Gmail and on mobile.")}
        </p>
      </div>
    </div>
  );
}
