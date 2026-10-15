// Inline nb/en pairs for the demo's interface text: data stays Norwegian in both languages, as in production.
import { useStore } from "../lib/store";

export type L = (nb: string, en: string) => string;

export function useL(): L {
  const lang = useStore((s) => s.lang);
  return (nb, en) => (lang === "nb" ? nb : en);
}
