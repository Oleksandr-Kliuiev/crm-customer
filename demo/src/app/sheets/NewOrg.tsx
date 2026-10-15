// New organisation: type a name or org. no. → pick the Brønnøysund hit → the fields fill themselves.
import { AnimatePresence, motion } from "motion/react";
import { BadgeCheck, Building, Check, Loader, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Sheet } from "../../components/overlays";
import { Button, inputClass } from "../../components/ui";
import type { BrregEntry } from "../../data/types";
import { createOrgFromBrreg } from "../../lib/actions";
import { fmtOrgnr } from "../../lib/format";
import { go, openSheet, toast, useStore } from "../../lib/store";

export function NewOrgSheet({ open }: { open: boolean }) {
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
    const id = window.setTimeout(() => setLoading(false), 380);
    return () => window.clearTimeout(id);
  }, [q]);

  const hits = useMemo(() => {
    const term = q.trim().toLowerCase().replace(/\s/g, "");
    if (term.length < 2) return [];
    return pool.filter((b) => b.name.toLowerCase().replace(/\s/g, "").includes(term) || b.orgnr.includes(term));
  }, [q, pool]);

  const fields: [string, string][] = chosen
    ? [
        ["Navn", chosen.name],
        ["Organisasjonsnummer", fmtOrgnr(chosen.orgnr)],
        ["Organisasjonsform", chosen.form],
        ["Forretningsadresse", `${chosen.address}, ${chosen.postnr}`],
        ["Kommune", chosen.kommune],
        ["Næringskode", `${chosen.nace.code} ${chosen.nace.label}`],
        ["Stiftet", String(chosen.founded)],
        ["Ansatte", String(chosen.employees)],
        ["Daglig leder", chosen.manager],
      ]
    : [];
  const exists = chosen ? orgs.some((o) => o.orgnr === chosen.orgnr) : false;

  return (
    <Sheet
      open={open}
      onClose={() => openSheet(null)}
      title="Ny organisasjon"
      subtitle="Oppslag i Enhetsregisteret (Brønnøysundregistrene) · simulert med fiktive data"
      footer={
        <>
          <Button variant="ghost" onClick={() => openSheet(null)}>
            Avbryt
          </Button>
          <Button
            variant="primary"
            disabled={!chosen}
            icon={<Check size={15} />}
            onClick={() => {
              if (!chosen) return;
              const id = createOrgFromBrreg(chosen);
              toast({ title: `${chosen.name} er opprettet`, body: "Daglig leder lagt til som kontakt", tone: "success" });
              go({ page: "org", id });
            }}
          >
            {exists ? "Åpne organisasjonen" : "Opprett organisasjon"}
          </Button>
        </>
      }
    >
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setChosen(null);
          }}
          placeholder="Navn eller organisasjonsnummer"
          className={`${inputClass} h-10 pl-9`}
          aria-label="Søk i Enhetsregisteret"
        />
        {loading && <Loader size={15} className="absolute top-1/2 right-3 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>

      {!chosen && (
        <ul className="mt-3 flex flex-col gap-1.5">
          <AnimatePresence initial={false}>
            {!loading &&
              hits.map((b, i) => (
                <motion.li key={b.orgnr} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.05 } }} exit={{ opacity: 0 }}>
                  <button type="button" onClick={() => setChosen(b)} className="flex w-full items-center gap-3 rounded-lg border border-border p-3 text-left hover:bg-accent/60">
                    <Building size={17} className="text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{b.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        <span className="font-mono">{fmtOrgnr(b.orgnr)}</span> · {b.kommune} · {b.nace.label}
                      </span>
                    </span>
                  </button>
                </motion.li>
              ))}
          </AnimatePresence>
          {!loading && q.trim().length >= 2 && hits.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Ingen treff. Prøv «hav», «myr» eller et organisasjonsnummer.</li>}
        </ul>
      )}

      {chosen && (
        <div className="mt-4">
          <p className="mb-3 flex items-center gap-1.5 text-sm font-medium text-success-subtle-foreground">
            <BadgeCheck size={16} /> Hentet fra Enhetsregisteret — kontroller og opprett
          </p>
          <motion.dl initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }} className="flex flex-col gap-2">
            {fields.map(([label, value]) => (
              <motion.div
                key={label}
                variants={{ hidden: { opacity: 0, x: 12 }, show: { opacity: 1, x: 0 } }}
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className="flex flex-col gap-0.5 rounded-lg border border-border px-3 py-2"
              >
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-sm font-medium">{value}</dd>
              </motion.div>
            ))}
          </motion.dl>
          <p className="mt-3 text-xs text-muted-foreground">Roller hentes uten fødselsdato. Opplysningene holdes oppdatert hver natt fra registerets endringslogg.</p>
        </div>
      )}
    </Sheet>
  );
}
