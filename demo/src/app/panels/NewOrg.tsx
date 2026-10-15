// «Ny organisasjon» (design-system §4.3): one field takes a name or an org. number, Brønnøysund answers as you type,
// a duplicate is caught before it is created, and the chosen record fills every field.
import { AnimatePresence, motion } from "motion/react";
import { BadgeCheck, Building2, Check, Loader2, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Sheet } from "../../components/overlays";
import { Button, inputClass } from "../../components/ui";
import type { BrregEntry } from "../../data/types";
import { useL } from "../../i18n/l";
import { createOrgFromBrreg } from "../../lib/actions";
import { fmtOrgnr } from "../../lib/format";
import { go, openSheet, toast, useStore } from "../../lib/store";

export function NewOrgSheet({ open }: { open: boolean }) {
  const l = useL();
  const pool = useStore((s) => s.db.brreg);
  const orgs = useStore((s) => s.db.orgs);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [chosen, setChosen] = useState<BrregEntry | null>(null);

  useEffect(() => {
    if (open) {
      setQ("fjord");
      setChosen(null);
    }
  }, [open]);

  useEffect(() => {
    setLoading(true);
    const id = window.setTimeout(() => setLoading(false), 320);
    return () => window.clearTimeout(id);
  }, [q]);

  const hits = useMemo(() => {
    const term = q.trim().toLowerCase().replace(/\s/g, "");
    if (term.length < 2) return [];
    return pool.filter((b) => b.name.toLowerCase().replace(/\s/g, "").includes(term) || b.orgnr.includes(term));
  }, [q, pool]);

  const exists = chosen ? orgs.find((o) => o.orgnr === chosen.orgnr) : undefined;
  const fields: [string, string][] = chosen
    ? [
        [l("Navn", "Name"), chosen.name],
        [l("Organisasjonsnummer", "Organisation number"), fmtOrgnr(chosen.orgnr)],
        [l("Organisasjonsform", "Organisation form"), chosen.form],
        [l("Forretningsadresse", "Business address"), `${chosen.address}, ${chosen.postnr}`],
        [l("Kommune", "Municipality"), chosen.kommune],
        [l("Næringskode", "Industry code"), `${chosen.nace.code} ${chosen.nace.label}`],
        [l("Stiftet", "Founded"), String(chosen.founded)],
        [l("Ansatte", "Employees"), String(chosen.employees)],
        [l("Daglig leder", "Managing director"), chosen.manager],
      ]
    : [];

  return (
    <Sheet
      open={open}
      onClose={() => openSheet(null)}
      title={l("Ny organisasjon", "New organisation")}
      subtitle={l("Oppslag i Enhetsregisteret · fiktive data i demoen", "Lookup in the Central Coordinating Register · fictional data in the demo")}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={() => openSheet(null)}>
            {l("Avbryt", "Cancel")}
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={!chosen}
            icon={<Check size={15} />}
            onClick={() => {
              if (!chosen) return;
              const id = createOrgFromBrreg(chosen);
              if (!exists) toast({ title: l(`${chosen.name} er opprettet`, `${chosen.name} was created`), body: l("Daglig leder er lagt til som kontakt", "The managing director is added as a contact"), tone: "success" });
              go({ page: "org", id });
            }}
          >
            {exists ? l("Åpne organisasjonen", "Open the organisation") : l("Opprett organisasjon", "Create organisation")}
          </Button>
        </>
      }
    >
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
        <input
          autoFocus
          value={q}
          onChange={(e) => (setQ(e.target.value), setChosen(null))}
          placeholder={l("Navn eller organisasjonsnummer", "Name or organisation number")}
          aria-label={l("Søk i Enhetsregisteret", "Search the register")}
          className={`${inputClass} h-10 pl-9`}
        />
        {loading && <Loader2 size={15} className="absolute top-1/2 right-3 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>

      {!chosen && (
        <ul className="mt-3 flex flex-col gap-1.5">
          <AnimatePresence initial={false}>
            {!loading &&
              hits.map((b, i) => {
                const dup = orgs.some((o) => o.orgnr === b.orgnr);
                return (
                  <motion.li key={b.orgnr} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.04 } }} exit={{ opacity: 0 }}>
                    <button type="button" onClick={() => setChosen(b)} className="focus-ring flex w-full items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-left transition-colors hover:bg-accent/50">
                      <Building2 size={16} className="text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{b.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          <span className="tabular-nums">{fmtOrgnr(b.orgnr)}</span> · {b.kommune} · {b.nace.label}
                        </span>
                      </span>
                      {dup && <span className="rounded bg-warning-subtle px-1.5 py-0.5 text-[11px] font-medium text-warning-subtle-foreground">{l("Finnes allerede", "Already exists")}</span>}
                    </button>
                  </motion.li>
                );
              })}
          </AnimatePresence>
          {!loading && q.trim().length >= 2 && hits.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">{l("Ingen treff. Prøv «hav», «myr» eller et organisasjonsnummer.", "No results. Try «hav», «myr» or an organisation number.")}</li>}
        </ul>
      )}

      {chosen && (
        <div className="mt-4">
          <p className="mb-3 flex items-center gap-1.5 text-sm font-medium text-success-subtle-foreground">
            <BadgeCheck size={16} /> {exists ? l("Finnes allerede i CRM — åpne i stedet for å lage en dublett", "Already in the CRM — open it instead of creating a duplicate") : l("Hentet fra Enhetsregisteret — kontroller og opprett", "Fetched from the register — check and create")}
          </p>
          <motion.dl initial="hide" animate="show" variants={{ show: { transition: { staggerChildren: 0.04 } } }} className="divide-y divide-border rounded-lg border border-border">
            {fields.map(([label, value]) => (
              <motion.div key={label} variants={{ hide: { opacity: 0, x: 8 }, show: { opacity: 1, x: 0 } }} className="grid grid-cols-[150px_minmax(0,1fr)] gap-3 px-3 py-2 text-[13px]">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </motion.div>
            ))}
          </motion.dl>
          <p className="mt-3 text-xs text-muted-foreground">{l("Roller hentes uten fødselsdato. Opplysningene holdes oppdatert hver natt fra registerets endringslogg.", "Roles are fetched without dates of birth. The data is kept up to date every night from the register's change log.")}</p>
        </div>
      )}
    </Sheet>
  );
}
