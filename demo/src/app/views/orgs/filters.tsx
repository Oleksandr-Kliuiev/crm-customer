// Filter chips for lists (design-system §8): a facet menu with counts, and the active choice written out as a chip
// with its own «×». The list owns the state; these only render it.
import { ChevronDown, X } from "lucide-react";
import { Menu, MenuItem } from "../../../components/float";

export interface Facet {
  key: string;
  label: string;
  options: { value: string; label: string; count: number }[];
}

export function FacetMenu({ facet, selected, onToggle }: { facet: Facet; selected: string[]; onToggle: (value: string) => void }) {
  const active = selected.length > 0;
  const shown = active ? (selected.length === 1 ? (facet.options.find((o) => o.value === selected[0])?.label ?? selected[0]) : `${selected.length}`) : "";
  return (
    <Menu
      label={facet.label}
      width={232}
      trigger={(p) => (
        <span className={`inline-flex h-8 items-center rounded-md border text-[13px] transition-colors ${active ? "border-ring/50 bg-selected text-selected-foreground" : "border-border border-dashed text-muted-foreground hover:bg-accent hover:text-foreground"}`}>
          <button {...p} type="button" className="focus-ring inline-flex h-full items-center gap-1 rounded-md pr-1.5 pl-2.5">
            {facet.label}
            {active && <span className="font-medium">: {shown}</span>}
            {!active && <ChevronDown size={13} />}
          </button>
          {active && (
            <button type="button" aria-label={`Fjern filteret ${facet.label}`} onClick={() => selected.forEach(onToggle)} className="focus-ring mr-1 inline-flex size-5 items-center justify-center rounded hover:bg-background/60">
              <X size={12} />
            </button>
          )}
        </span>
      )}
    >
      {facet.options.map((o) => (
        <MenuItem key={o.value} checked={selected.includes(o.value)} keepOpen onSelect={() => onToggle(o.value)} hint={o.count}>
          {o.label}
        </MenuItem>
      ))}
    </Menu>
  );
}
