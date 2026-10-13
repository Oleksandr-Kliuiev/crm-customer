"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { SignInButton } from "./sign-in-button.tsx";

/** Sign-in card body: the Microsoft button and, after a failed attempt, an alert with the error code. */
export function SignInPanel({
  initialError,
  returnTo,
}: {
  readonly initialError: string | null;
  /** Same-origin path to open after sign-in (checked by the page). */
  readonly returnTo: string;
}) {
  const t = useTranslations("signIn");
  const [error, setError] = useState(initialError);
  return (
    <div className="mt-8 flex flex-col gap-4">
      {error === null ? null : (
        <div role="alert" className="rounded-md border border-destructive-subtle-foreground/30 bg-destructive-subtle p-3 text-sm text-destructive-subtle-foreground">
          <p>{t("failed")}</p>
          <p className="mt-1 font-mono text-xs">{t("errorCode", { code: error })}</p>
        </div>
      )}
      <SignInButton onFailure={setError} returnTo={returnTo} />
    </div>
  );
}
