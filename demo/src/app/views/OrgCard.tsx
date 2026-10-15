// Organisation card: registry facts, people, applications and the shared timeline in one place.
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, BadgeCheck, Mail, MapPin, Signature, UserRound } from "lucide-react";
import { useState } from "react";
import { ActivityItem } from "../../components/ActivityItem";
import { Avatar, Badge, Button, Card, Tag } from "../../components/ui";
import { TAG_HUES } from "../../data/catalog";
import { useT } from "../../i18n/strings";
import { fmtNumber, fmtOrgnr } from "../../lib/format";
import { go, openSheet, useStore } from "../../lib/store";
import { Composer } from "./Composer";

const STAGE_NB: Record<string, string> = { received: "Mottatt", review: "Under vurdering", jury: "Hos juryen", recommended: "Innstilt", declined: "Avslått" };

export function OrgCard({ id }: { id: string }) {
  const t = useT();
  const lang = useStore((s) => s.lang);
  const org = useStore((s) => s.db.orgs.find((o) => o.id === id));
  const activities = useStore((s) => s.db.activities);
  const persons = useStore((s) => s.db.persons);
  const apps = useStore((s) => s.db.applications);
  const staff = useStore((s) => s.db.staff);
  const [tab, setTab] = useState<"timeline" | "people" | "apps">("timeline");
  if (!org) return <p className="text-muted-foreground">Fant ikke organisasjonen.</p>;
  const owner = staff.find((s) => s.id === org.ownerId)!;
  const people = persons.filter((p) => p.orgId === org.id);
  const orgApps = apps.filter((a) => a.orgId === org.id);
  const feed = activities.filter((a) => a.orgId === org.id);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <button type="button" onClick={() => go({ page: "orgs" })} className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft size={15} /> {t("orgs.title")}
      </button>
      <header className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <motion.h1 layoutId={`org-name-${org.id}`} className="text-2xl font-semibold tracking-tight">
            {org.name}
          </motion.h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="font-mono">{fmtOrgnr(org.orgnr)}</span>
            <span data-tour="org-brreg">
              <Badge tone="success">
                <BadgeCheck size={12} /> {t("org.brreg")}
              </Badge>
            </span>
            <Badge tone="info">{org.phase}</Badge>
            {org.tags.map((tg) => (
              <Tag key={tg} label={tg} hue={TAG_HUES[tg] ?? 1} />
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={<Mail size={15} />} onClick={() => openSheet({ kind: "email", orgId: org.id, personId: people[0]?.id })}>
            {t("org.sendEmail")}
          </Button>
          <Button variant="primary" icon={<Signature size={15} />} onClick={() => openSheet({ kind: "sign", orgId: org.id })} data-tour="org-sign">
            {t("org.sign")}
          </Button>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex gap-1 border-b border-border">
            {(
              [
                ["timeline", `${t("org.timeline")} · ${feed.length}`],
                ["people", `${t("org.people")} · ${people.length}`],
                ["apps", `${t("org.apps")} · ${orgApps.length}`],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setTab(k)} className={`relative px-3 py-2 text-sm ${tab === k ? "font-medium" : "text-muted-foreground hover:text-foreground"}`}>
                {label}
                {tab === k && <motion.span layoutId="org-tab" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
              </button>
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>
              {tab === "timeline" && (
                <div className="flex flex-col gap-3">
                  <Composer orgId={org.id} />
                  <ul className="flex flex-col">
                    <AnimatePresence initial={false}>
                      {feed.map((a) => (
                        <ActivityItem key={a.id} a={a} showOrg={false} />
                      ))}
                    </AnimatePresence>
                  </ul>
                </div>
              )}
              {tab === "people" && (
                <ul className="flex flex-col gap-2">
                  {people.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 rounded-lg border border-border p-3">
                      <Avatar name={`${p.first} ${p.last}`} hue={(p.first.charCodeAt(0) * 37) % 360} size={34} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">
                          {p.first} {p.last}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {p.title} · {p.email}
                        </p>
                      </div>
                      <div className="hidden flex-col items-end gap-1 text-xs sm:flex">
                        <Badge tone={p.consentNews ? "success" : "neutral"}>Nyhetsbrev: {p.consentNews ? "ja" : "nei"}</Badge>
                        <Badge tone={p.consentTracking ? "success" : "neutral"}>Sporing: {p.consentTracking ? "ja" : "nei"}</Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {tab === "apps" && (
                <ul className="flex flex-col gap-2">
                  {orgApps.length === 0 && <li className="text-sm text-muted-foreground">Ingen søknader ennå.</li>}
                  {orgApps.map((a) => (
                    <li key={a.id}>
                      <button type="button" onClick={() => openSheet({ kind: "app", id: a.id })} className="flex w-full items-center gap-3 rounded-lg border border-border p-3 text-left hover:bg-accent/50">
                        <span className="font-mono text-xs text-muted-foreground">{a.caseNo}</span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">{a.title}</span>
                        <Badge tone="info">{STAGE_NB[a.stage]}</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <aside className="flex flex-col gap-4">
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Nøkkeltall</h2>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Ansatte</dt>
                <dd className="font-medium tnum">{org.employees}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Omsetning 2025</dt>
                <dd className="font-medium tnum">{org.revenueMnok ? `${fmtNumber(org.revenueMnok, lang, 1)} MNOK` : "–"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Stiftet</dt>
                <dd className="font-medium tnum">{org.founded}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Kommune</dt>
                <dd className="font-medium">{org.kommune}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Næringskode</dt>
                <dd className="font-medium">
                  <span className="font-mono text-xs">{org.nace.code}</span> {org.nace.label}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Adresse</dt>
                <dd className="flex items-center gap-1 font-medium">
                  <MapPin size={13} className="text-muted-foreground" /> {org.address}, {org.postnr}
                </dd>
              </div>
            </dl>
          </Card>
          <Card className="p-4">
            <h2 className="mb-3 text-sm font-semibold">Ansvarlig rådgiver</h2>
            <div className="flex items-center gap-3">
              <Avatar name={owner.name} hue={owner.hue} size={34} />
              <div>
                <p className="text-sm font-medium">{owner.name}</p>
                <p className="text-xs text-muted-foreground">{owner.title}</p>
              </div>
            </div>
          </Card>
          <Card className="p-4">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <UserRound size={15} /> Kontakter
            </h2>
            <ul className="flex flex-col gap-1.5 text-sm">
              {people.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {p.first} {p.last}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{p.title}</span>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  );
}
