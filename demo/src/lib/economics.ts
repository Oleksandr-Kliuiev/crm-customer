// Value model for the concept page: money (HubSpot licence vs. own CRM running costs) and time (manual work the
// system takes over). HubSpot figures are list prices in USD reported by independent pricing overviews in October
// 2026 (HubSpot's own pricing page renders dynamically); the viewer is asked to use their own invoice. Every time
// figure is an adjustable assumption, shown next to the result.
export const USD_NOK = 10.5;
export const WORK_WEEK_HOURS = 37.5;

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
  appsPerYear: number;
  minutesPerApp: number;
  eventsPerYear: number;
  hoursPerEvent: number;
  orgsPerYear: number;
  minutesPerOrg: number;
  internalRate: number;
}

export const DEFAULTS: Inputs = {
  preset: "pro10k",
  invoicePerYear: 300_000,
  investment: 200_000,
  runPerMonth: 700,
  maintHours: 8,
  rate: 850,
  years: 5,
  appsPerYear: 80,
  minutesPerApp: 45,
  eventsPerYear: 20,
  hoursPerEvent: 3,
  orgsPerYear: 100,
  minutesPerOrg: 6,
  internalRate: 600,
};

export interface Result {
  hubspotMonthly: number;
  ownMonthly: number;
  cashPerYear: number;
  hoursSaved: number;
  weeksSaved: number;
  timeValuePerYear: number;
  months: number;
  hubspot: number[];
  own: number[];
  breakEvenMonth: number | null;
  breakEvenWithTime: number | null;
  savings: number;
}

export function hoursSaved(i: Inputs): number {
  return (i.appsPerYear * i.minutesPerApp) / 60 + i.eventsPerYear * i.hoursPerEvent + (i.orgsPerYear * i.minutesPerOrg) / 60;
}

export function compute(i: Inputs): Result {
  const preset = PRESETS.find((p) => p.id === i.preset)!;
  const hubspotMonthly = i.preset === "invoice" ? i.invoicePerYear / 12 : preset.usdPerMonth * USD_NOK;
  const ownMonthly = i.runPerMonth + i.maintHours * i.rate;
  const hours = hoursSaved(i);
  const timeValuePerYear = hours * i.internalRate;
  const months = i.years * 12;
  const hubspot: number[] = [];
  const own: number[] = [];
  for (let m = 0; m <= months; m++) {
    hubspot.push(hubspotMonthly * m);
    own.push(i.investment + ownMonthly * m);
  }
  const gap = hubspotMonthly - ownMonthly;
  const gapWithTime = gap + timeValuePerYear / 12;
  return {
    hubspotMonthly,
    ownMonthly,
    cashPerYear: gap * 12,
    hoursSaved: hours,
    weeksSaved: hours / WORK_WEEK_HOURS,
    timeValuePerYear,
    months,
    hubspot,
    own,
    breakEvenMonth: gap > 0 ? Math.ceil(i.investment / gap) : null,
    breakEvenWithTime: gapWithTime > 0 ? Math.ceil(i.investment / gapWithTime) : null,
    savings: hubspot[months]! - own[months]!,
  };
}
