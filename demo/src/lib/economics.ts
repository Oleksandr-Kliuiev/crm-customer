// Cost comparison model for the concept page. HubSpot figures are list prices in USD reported by independent pricing
// overviews in October 2026 (HubSpot's own pricing page renders dynamically); the viewer is asked to use their invoice.
export const USD_NOK = 10.5;

export interface HubspotPreset {
  id: "pro" | "pro10k" | "invoice";
  label: string;
  detail: string;
  usdPerMonth: number;
}

export const PRESETS: HubspotPreset[] = [
  {
    id: "pro",
    label: "Professional",
    detail: "Marketing Hub Pro ($800, 3 seter) + 5 seter à $50 + 3 Sales Hub Pro à $90",
    usdPerMonth: 800 + 5 * 50 + 3 * 90,
  },
  {
    id: "pro10k",
    label: "Professional, 10 000 kontakter",
    detail: "Som over + 8 000 markedsføringskontakter ut over de 2 000 inkluderte (2 × $250)",
    usdPerMonth: 800 + 5 * 50 + 3 * 90 + 2 * 250,
  },
  { id: "invoice", label: "Deres faktura", detail: "Legg inn det dere faktisk betaler per år", usdPerMonth: 0 },
];

export interface Inputs {
  preset: HubspotPreset["id"];
  invoicePerYear: number;
  investment: number;
  runPerMonth: number;
  maintHours: number;
  rate: number;
  years: 3 | 5;
}

export const DEFAULTS: Inputs = {
  preset: "pro10k",
  invoicePerYear: 300_000,
  investment: 200_000,
  runPerMonth: 700,
  maintHours: 8,
  rate: 850,
  years: 5,
};

export interface Result {
  hubspotMonthly: number;
  ownMonthly: number;
  months: number;
  hubspot: number[];
  own: number[];
  breakEvenMonth: number | null;
  savings: number;
}

export function compute(i: Inputs): Result {
  const preset = PRESETS.find((p) => p.id === i.preset)!;
  const hubspotMonthly = i.preset === "invoice" ? i.invoicePerYear / 12 : preset.usdPerMonth * USD_NOK;
  const ownMonthly = i.runPerMonth + i.maintHours * i.rate;
  const months = i.years * 12;
  const hubspot: number[] = [];
  const own: number[] = [];
  for (let m = 0; m <= months; m++) {
    hubspot.push(hubspotMonthly * m);
    own.push(i.investment + ownMonthly * m);
  }
  const gap = hubspotMonthly - ownMonthly;
  const breakEvenMonth = gap > 0 ? Math.ceil(i.investment / gap) : null;
  return {
    hubspotMonthly,
    ownMonthly,
    months,
    hubspot,
    own,
    breakEvenMonth: breakEvenMonth !== null && breakEvenMonth <= months ? breakEvenMonth : breakEvenMonth,
    savings: hubspot[months]! - own[months]!,
  };
}
