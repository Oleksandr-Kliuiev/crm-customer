"use client";

import { Button } from "@crm/ui/components/ui/button";
import { useTranslations } from "next-intl";
import { useState } from "react";

/**
 * Starts the Entra ID sign-in: Better Auth answers with the authorize URL (state and PKCE verifier are kept server
 * side), then the browser leaves for Microsoft (or the local mock provider). No credentials pass through this page.
 */
export function SignInButton({
  onFailure,
  returnTo,
}: {
  readonly onFailure: (code: string) => void;
  readonly returnTo: string;
}) {
  const t = useTranslations("signIn");
  const [pending, setPending] = useState(false);

  async function start(): Promise<void> {
    // The button stays enabled and focusable while pending (design-system §5.3, §6.5); repeat clicks are ignored here.
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider: "microsoft", callbackURL: returnTo, errorCallbackURL: "/sign-in" }),
      });
      const body = (await response.json()) as { url?: unknown };
      if (!response.ok || typeof body.url !== "string") throw new Error(`sign-in start: ${String(response.status)}`);
      window.location.assign(body.url);
    } catch {
      setPending(false);
      onFailure("sign_in_start_failed");
    }
  }

  return (
    <>
      <Button size="lg" className="h-(--control-h-public) w-full" onClick={() => void start()}>
        {pending ? t("pending") : t("microsoft")}
      </Button>
      <span role="status" className="sr-only">
        {pending ? t("pending") : null}
      </span>
    </>
  );
}
