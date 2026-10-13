"use client";

import { Button } from "@crm/ui/components/ui/button";
import { useTranslations } from "next-intl";

/**
 * Error boundary content (design-system §6.4, §6.6): a persistent alert with "Prøv igjen" and the error digest as
 * "Feilkode" for support; no personal data and no stack trace. `touch` gives the jury frame its 44 px target.
 */
export function ErrorAlert({
  error,
  reset,
  touch = false,
}: {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
  readonly touch?: boolean;
}) {
  const t = useTranslations("errors");
  return (
    <section
      role="alert"
      className="flex max-w-xl flex-col items-start gap-3 rounded-xl border border-destructive-subtle-foreground/30 bg-destructive-subtle p-6 text-destructive-subtle-foreground"
    >
      <h1 className="text-xl font-semibold">{t("title")}</h1>
      <p className="text-sm">{t("lead")}</p>
      {error.digest === undefined ? null : <p className="font-mono text-xs">{t("code", { code: error.digest })}</p>}
      <Button variant="outline" className={touch ? "h-(--control-h-public)" : undefined} onClick={reset}>
        {t("retry")}
      </Button>
    </section>
  );
}
